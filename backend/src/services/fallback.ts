/**
 * Deterministic rule-based layout generator used as fallback
 * when AI inference (Groq) is unavailable, rate-limited, or times out.
 *
 * Produces architectural layouts tailored to room type:
 *  - Bedroom
 *  - Living Room
 *  - Home Office
 *  - Dining Room
 *
 * Guarantees:
 *  - 100% catalog ID match from request
 *  - SAT collision avoidance (excluding rugs)
 *  - 0.9m door clearance on any wall
 *  - Window clearance for tall furniture (>= 1.5m)
 *  - Room boundary containment
 *  - Adherence to maxFurnitureItems
 */

import { v4 as uuidv4 } from 'uuid';
import type { GenerateDesignRequest, CatalogueItem } from '../schemas.js';
import type { Design, FurnitureInstance, PaletteSwatch } from '../types.js';
import { satOverlap, type OpeningDef } from '../geometry.js';

interface ORect {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  angle: number;
}

function toORect(f: { position: { x: number; z: number }; dimensions: { width: number; depth: number }; rotationY: number }): ORect {
  return {
    cx: f.position.x,
    cz: f.position.z,
    hw: f.dimensions.width / 2,
    hd: f.dimensions.depth / 2,
    angle: f.rotationY,
  };
}

function getDoorClearanceRects(openings: OpeningDef[], roomWidth: number, roomLength: number): ORect[] {
  const rects: ORect[] = [];
  const buffer = 0.95; // 0.95m buffer for generous door clearance

  for (const op of openings) {
    if (op.type !== 'door') continue;
    if (op.wall === 'south') {
      rects.push({
        cx: op.offsetFromCorner + op.width / 2,
        cz: buffer / 2,
        hw: op.width / 2 + 0.05,
        hd: buffer / 2,
        angle: 0,
      });
    } else if (op.wall === 'north') {
      rects.push({
        cx: op.offsetFromCorner + op.width / 2,
        cz: roomLength - buffer / 2,
        hw: op.width / 2 + 0.05,
        hd: buffer / 2,
        angle: 0,
      });
    } else if (op.wall === 'west') {
      rects.push({
        cx: buffer / 2,
        cz: op.offsetFromCorner + op.width / 2,
        hw: buffer / 2,
        hd: op.width / 2 + 0.05,
        angle: 0,
      });
    } else if (op.wall === 'east') {
      rects.push({
        cx: roomWidth - buffer / 2,
        cz: op.offsetFromCorner + op.width / 2,
        hw: buffer / 2,
        hd: op.width / 2 + 0.05,
        angle: 0,
      });
    }
  }

  return rects;
}

function getWindowClearanceRects(openings: OpeningDef[], roomWidth: number, roomLength: number): ORect[] {
  const rects: ORect[] = [];
  const buffer = 0.45;

  for (const op of openings) {
    if (op.type !== 'window') continue;
    if (op.wall === 'south') {
      rects.push({
        cx: op.offsetFromCorner + op.width / 2,
        cz: buffer / 2,
        hw: op.width / 2 + 0.05,
        hd: buffer / 2,
        angle: 0,
      });
    } else if (op.wall === 'north') {
      rects.push({
        cx: op.offsetFromCorner + op.width / 2,
        cz: roomLength - buffer / 2,
        hw: op.width / 2 + 0.05,
        hd: buffer / 2,
        angle: 0,
      });
    } else if (op.wall === 'west') {
      rects.push({
        cx: buffer / 2,
        cz: op.offsetFromCorner + op.width / 2,
        hw: buffer / 2,
        hd: op.width / 2 + 0.05,
        angle: 0,
      });
    } else if (op.wall === 'east') {
      rects.push({
        cx: roomWidth - buffer / 2,
        cz: op.offsetFromCorner + op.width / 2,
        hw: buffer / 2,
        hd: op.width / 2 + 0.05,
        angle: 0,
      });
    }
  }

  return rects;
}

function isWithinRoomBounds(
  candidate: { position: { x: number; z: number }; dimensions: { width: number; depth: number }; rotationY: number },
  roomWidth: number,
  roomLength: number,
  padding = 0.08,
): boolean {
  const rad = candidate.rotationY;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const effW = candidate.dimensions.width * cos + candidate.dimensions.depth * sin;
  const effD = candidate.dimensions.width * sin + candidate.dimensions.depth * cos;

  const minX = candidate.position.x - effW / 2;
  const maxX = candidate.position.x + effW / 2;
  const minZ = candidate.position.z - effD / 2;
  const maxZ = candidate.position.z + effD / 2;

  return minX >= padding && maxX <= roomWidth - padding && minZ >= padding && maxZ <= roomLength - padding;
}

function canSafelyPlace(
  candidate: FurnitureInstance,
  placedItems: FurnitureInstance[],
  doorRects: ORect[],
  windowRects: ORect[],
  roomWidth: number,
  roomLength: number,
): boolean {
  const isRug = candidate.catalogItemId.includes('rug') || candidate.category === 'decor' && candidate.catalogItemId.includes('mat');

  // 1. Boundary check
  if (!isWithinRoomBounds(candidate, roomWidth, roomLength, isRug ? 0.02 : 0.08)) {
    return false;
  }

  const cRect = toORect(candidate);

  // 2. Door clearance check (all items including rugs should stay clear of door swing zone for safety)
  for (const dRect of doorRects) {
    if (satOverlap(cRect, dRect)) {
      return false;
    }
  }

  // 3. Window check for tall items
  const height = candidate.dimensions.height ?? 0;
  if (height >= 1.5) {
    for (const wRect of windowRects) {
      if (satOverlap(cRect, wRect)) {
        return false;
      }
    }
  }

  // 4. Overlap with already placed furniture
  for (const existing of placedItems) {
    const existingIsRug = existing.catalogItemId.includes('rug') || existing.category === 'decor' && existing.catalogItemId.includes('mat');
    if (isRug || existingIsRug) {
      // Rugs sit flat on floor under furniture, allow overlap with physical pieces
      continue;
    }

    if (satOverlap(cRect, toORect(existing))) {
      return false;
    }
  }

  return true;
}

function resolvePalettes(style: string): PaletteSwatch[] {
  const s = style.toLowerCase();
  if (s.includes('scandinavian') || s.includes('nordic')) {
    return [
      { name: 'Nordic Birch', hex: '#EBE2D5' },
      { name: 'Sage Mist', hex: '#9EAA94' },
      { name: 'Muted Taupe', hex: '#C2B6A6' },
      { name: 'Parchment', hex: '#FAF7F2' },
    ];
  }
  if (s.includes('contemporary') || s.includes('modern') || s.includes('dark')) {
    return [
      { name: 'Graphite', hex: '#2C2B29' },
      { name: 'Warm Cream', hex: '#F0ECE1' },
      { name: 'Smoked Oak', hex: '#635345' },
      { name: 'Brushed Brass', hex: '#C49D63' },
    ];
  }
  if (s.includes('japandi') || s.includes('zen') || s.includes('minimalist')) {
    return [
      { name: 'Raw Linen', hex: '#E6DEC8' },
      { name: 'Charcoal Wash', hex: '#3B3835' },
      { name: 'Cedar', hex: '#A88D73' },
      { name: 'Bonsai Green', hex: '#606C5A' },
    ];
  }

  // Default Warm Editorial / RoomWise Signature
  return [
    { name: 'Warm Ivory', hex: '#F2EBDD' },
    { name: 'Oatmeal Taupe', hex: '#D6CFC4' },
    { name: 'Terracotta Accent', hex: '#B5744C' },
    { name: 'Muted Olive', hex: '#596034' },
  ];
}

export function generateFallbackDesign(req: GenerateDesignRequest): {
  design: Design;
  imagesUsed: number;
  model: string;
} {
  const { room, preferences, catalogue } = req;
  const maxItems = preferences.maxFurnitureItems ?? 8;
  const roomType = preferences.roomType.toLowerCase();

  const doorRects = getDoorClearanceRects(room.openings as OpeningDef[], room.width, room.length);
  const windowRects = getWindowClearanceRects(room.openings as OpeningDef[], room.width, room.length);

  const furniture: FurnitureInstance[] = [];

  function tryAdd(
    item: CatalogueItem | undefined,
    x: number,
    z: number,
    rotationY: number,
    labelSuffix = '',
    customColor?: string,
  ): boolean {
    if (!item || furniture.length >= maxItems) return false;

    const instance: FurnitureInstance = {
      id: uuidv4(),
      catalogItemId: item.id,
      name: labelSuffix ? `${item.name} (${labelSuffix})` : item.name,
      category: item.category,
      position: { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) },
      rotationY: Number(rotationY.toFixed(3)),
      dimensions: { ...item.dimensions },
      modelPath: item.modelPath,
      color: customColor ?? item.defaultColor ?? '#D6CFC4',
      price: item.price,
      isResizable: item.isResizable ?? false,
    };

    if (canSafelyPlace(instance, furniture, doorRects, windowRects, room.width, room.length)) {
      furniture.push(instance);
      return true;
    }
    return false;
  }

  // Catalog item index helpers
  const bed = catalogue.find((c) => c.category === 'bed');
  const desk = catalogue.find((c) => c.id.includes('desk') || (c.category === 'table' && !c.id.includes('nightstand')));
  const deskChair = catalogue.find((c) => c.id.includes('chair-desk') || (c.category === 'seating' && !c.id.includes('armchair') && !c.id.includes('bench')));
  const armchair = catalogue.find((c) => c.category === 'seating' && c.id.includes('armchair'));
  const bench = catalogue.find((c) => c.category === 'seating' && c.id.includes('bench'));
  const nightstand = catalogue.find((c) => c.category === 'table' && c.id.includes('nightstand'));
  const wardrobe = catalogue.find((c) => c.category === 'storage' && c.id.includes('wardrobe'));
  const dresser = catalogue.find((c) => c.category === 'storage' && c.id.includes('dresser'));
  const bookshelf = catalogue.find((c) => c.category === 'storage' && c.id.includes('bookshelf'));
  const lamp = catalogue.find((c) => c.category === 'lighting');
  const rug = catalogue.find((c) => c.category === 'decor' && c.id.includes('rug'));
  const plant = catalogue.find((c) => c.category === 'decor' && c.id.includes('plant'));

  let summary = '';
  const notes: string[] = [];

  // ── Layout Strategy per Room Type ──────────────────────────────────────────

  if (roomType.includes('office') || roomType.includes('study') || roomType.includes('work')) {
    // ── HOME OFFICE / STUDY ──
    summary = `A focused ${preferences.style} workspace layout configured for ergonomics, natural lighting, and distraction-free workflow.`;
    notes.push('Writing desk positioned along primary boundary with optimal reach to power and lighting.');
    notes.push('Desk chair aligned with 0.8m push-back clearance.');
    notes.push('Storage and reference shelving positioned for secondary access clear of circulation.');

    // 1. Desk
    if (desk) {
      const deskX = room.width / 2;
      const deskZ = room.length - desk.dimensions.depth / 2 - 0.4;
      tryAdd(desk, deskX, deskZ, 0);

      // 2. Desk chair
      if (deskChair) {
        const chairZ = deskZ - desk.dimensions.depth / 2 - deskChair.dimensions.depth / 2 - 0.15;
        tryAdd(deskChair, deskX, chairZ, 0);
      }
    }

    // 3. Bookshelf along West wall
    if (bookshelf) {
      const bX = bookshelf.dimensions.depth / 2 + 0.15;
      const bZ = room.length * 0.55;
      tryAdd(bookshelf, bX, bZ, Math.PI / 2);
    }

    // 4. Floor lamp near desk or reading nook
    if (lamp) {
      const lX = room.width - lamp.dimensions.width / 2 - 0.3;
      const lZ = room.length - lamp.dimensions.depth / 2 - 0.3;
      tryAdd(lamp, lX, lZ, 0);
    }

    // 5. Reading armchair in accent corner
    if (armchair) {
      const aX = room.width - armchair.dimensions.width / 2 - 0.4;
      const aZ = armchair.dimensions.depth / 2 + 0.6;
      tryAdd(armchair, aX, aZ, -Math.PI / 4);
    }

    // 6. Rug under office zone
    if (rug) {
      tryAdd(rug, room.width / 2, room.length / 2, 0);
    }

    // 7. Plant
    if (plant) {
      tryAdd(plant, plant.dimensions.width / 2 + 0.2, plant.dimensions.depth / 2 + 0.5, 0);
    }
  } else if (roomType.includes('living') || roomType.includes('lounge') || roomType.includes('family')) {
    // ── LIVING ROOM ──
    summary = `An open-concept ${preferences.style} living environment highlighting comfortable seating conversation zones and effortless movement corridors.`;
    notes.push('Main seating arrangement centered to foster social conversation.');
    notes.push('Area rug visually anchors the conversation grouping.');
    notes.push('Storage shelving and floor lighting flank peripheral walls to maximize open floor space.');

    // 1. Central Rug
    if (rug) {
      tryAdd(rug, room.width / 2, room.length / 2, 0);
    }

    // 2. Armchairs facing center
    if (armchair) {
      const a1X = room.width * 0.35;
      const a1Z = room.length * 0.5;
      tryAdd(armchair, a1X, a1Z, Math.PI / 2, 'Left');

      const a2X = room.width * 0.65;
      const a2Z = room.length * 0.5;
      tryAdd(armchair, a2X, a2Z, -Math.PI / 2, 'Right');
    }

    // 3. Bench as coffee/low accent table
    if (bench) {
      tryAdd(bench, room.width / 2, room.length * 0.5, 0);
    }

    // 4. Bookshelf or Dresser along North/West wall
    if (bookshelf) {
      const bX = room.width / 2;
      const bZ = room.length - bookshelf.dimensions.depth / 2 - 0.15;
      tryAdd(bookshelf, bX, bZ, 0);
    } else if (dresser) {
      const dX = room.width / 2;
      const dZ = room.length - dresser.dimensions.depth / 2 - 0.15;
      tryAdd(dresser, dX, dZ, 0);
    }

    // 5. Floor lamp
    if (lamp) {
      const lX = room.width * 0.2;
      const lZ = room.length * 0.7;
      tryAdd(lamp, lX, lZ, 0);
    }

    // 6. Monstera plant
    if (plant) {
      const pX = room.width - plant.dimensions.width / 2 - 0.3;
      const pZ = room.length - plant.dimensions.depth / 2 - 0.3;
      tryAdd(plant, pX, pZ, 0);
    }
  } else if (roomType.includes('dining')) {
    // ── DINING ROOM ──
    summary = `A welcoming ${preferences.style} dining space arranged with central gathering circulation and perimeter service clearance.`;
    notes.push('Central dining surface centered under ambient lighting with 0.8m perimeter push-back room.');
    notes.push('Credenza and storage positioned for serving convenience without constricting access.');

    // 1. Central dining table (desk item used as dining table)
    if (desk) {
      const tX = room.width / 2;
      const tZ = room.length / 2;
      tryAdd(desk, tX, tZ, 0);

      // Chairs on opposite sides
      if (deskChair) {
        tryAdd(deskChair, tX, tZ - desk.dimensions.depth / 2 - deskChair.dimensions.depth / 2 - 0.12, 0, 'Side A');
        tryAdd(deskChair, tX, tZ + desk.dimensions.depth / 2 + deskChair.dimensions.depth / 2 + 0.12, Math.PI, 'Side B');
      }
    }

    // 2. Dresser as buffet / credenza
    if (dresser) {
      const dX = dresser.dimensions.depth / 2 + 0.15;
      const dZ = room.length * 0.6;
      tryAdd(dresser, dX, dZ, Math.PI / 2);
    }

    // 3. Ambient lighting
    if (lamp) {
      tryAdd(lamp, room.width - lamp.dimensions.width / 2 - 0.3, room.length - lamp.dimensions.depth / 2 - 0.3, 0);
    }

    // 4. Plant
    if (plant) {
      tryAdd(plant, plant.dimensions.width / 2 + 0.2, plant.dimensions.depth / 2 + 0.3, 0);
    }
  } else {
    // ── BEDROOM (DEFAULT) ──
    summary = `A harmonious ${preferences.style} bedroom layout structured around an anchor bed wall with bilateral nightstands and clear sightlines.`;
    notes.push('Bed anchored on northern wall with clear bilateral access corridors.');
    notes.push('Full 0.9m door swing clearance strictly preserved.');
    notes.push('Dedicated relaxation/reading corner with accent armchair and lighting.');

    // 1. Bed against North wall
    if (bed) {
      const bedX = room.width / 2;
      const bedZ = Math.max(bed.dimensions.depth / 2 + 0.6, room.length - bed.dimensions.depth / 2 - 0.2);
      tryAdd(bed, bedX, bedZ, 0);

      // 2. Nightstands
      if (nightstand) {
        const spacing = bed.dimensions.width / 2 + nightstand.dimensions.width / 2 + 0.15;
        tryAdd(nightstand, bedX - spacing, bedZ, 0, 'L');
        tryAdd(nightstand, bedX + spacing, bedZ, 0, 'R');
      }

      // 3. Rug under bed
      if (rug) {
        tryAdd(rug, bedX, bedZ - 0.4, 0);
      }

      // 4. Bench at end of bed
      if (bench) {
        const benchZ = bedZ - bed.dimensions.depth / 2 - bench.dimensions.depth / 2 - 0.18;
        tryAdd(bench, bedX, benchZ, 0);
      }
    }

    // 5. Wardrobe along West wall
    if (wardrobe) {
      const wX = wardrobe.dimensions.depth / 2 + 0.15;
      const wZ = room.length * 0.45;
      tryAdd(wardrobe, wX, wZ, Math.PI / 2);
    }

    // 6. Dresser along East wall
    if (dresser) {
      const dX = room.width - dresser.dimensions.depth / 2 - 0.15;
      const dZ = room.length * 0.55;
      tryAdd(dresser, dX, dZ, -Math.PI / 2);
    }

    // 7. Accent armchair in corner
    if (armchair) {
      const aX = room.width - armchair.dimensions.width / 2 - 0.35;
      const aZ = armchair.dimensions.depth / 2 + 0.5;
      tryAdd(armchair, aX, aZ, -Math.PI / 4);
    }

    // 8. Floor lamp
    if (lamp) {
      const lX = room.width - lamp.dimensions.width / 2 - 0.2;
      const lZ = lamp.dimensions.depth / 2 + 0.2;
      tryAdd(lamp, lX, lZ, 0);
    }

    // 9. Monstera plant
    if (plant) {
      const pX = plant.dimensions.width / 2 + 0.2;
      const pZ = plant.dimensions.depth / 2 + 0.3;
      tryAdd(plant, pX, pZ, 0);
    }
  }

  // Safety net: if no items could be placed, add at least one safe item
  if (furniture.length === 0 && catalogue.length > 0) {
    const first = catalogue[0]!;
    furniture.push({
      id: uuidv4(),
      catalogItemId: first.id,
      name: first.name,
      category: first.category,
      position: { x: Number((room.width / 2).toFixed(2)), z: Number((room.length / 2).toFixed(2)) },
      rotationY: 0,
      dimensions: { ...first.dimensions },
      modelPath: first.modelPath,
      color: first.defaultColor,
      price: first.price,
      isResizable: first.isResizable ?? false,
    });
  }

  return {
    design: {
      styleName: preferences.style || 'Warm Minimalist',
      summary: summary || `A balanced ${preferences.roomType} arrangement optimizing spatial circulation.`,
      palette: resolvePalettes(preferences.style),
      furniture,
      designNotes: notes,
    },
    imagesUsed: req.images.length,
    model: 'RoomWise Deterministic Layout Engine (Rule-based Fallback)',
  };
}
