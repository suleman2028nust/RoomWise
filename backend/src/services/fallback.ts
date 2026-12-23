/**
 * Deterministic rule-based layout generator & design critic used as fallback
 * when AI inference (Groq) is unavailable, rate-limited, or times out.
 *
 * Coordinate & Rotation Convention (matches RoomViewport.tsx):
 *  - Origin (0, 0) = South-West floor corner
 *  - +x = East (0 .. room.width), +z = North (0 .. room.length)
 *  - Every furniture piece has its BACK at local -z and FRONT at local +z:
 *      rotationY = 0          -> back at South (z=0),           front faces North (+z)
 *      rotationY = Math.PI    -> back at North (z=room.length), front faces South (-z)
 *      rotationY = -Math.PI/2 -> back at West  (x=0),           front faces East  (+x)
 *      rotationY = Math.PI/2  -> back at East  (x=room.width),  front faces West  (-x)
 */

import { v4 as uuidv4 } from 'uuid';
import type { GenerateDesignRequest, SuggestDesignRequest, CatalogueItem } from '../schemas.js';
import type {
  Design,
  DesignSuggestionItem,
  DesignSuggestionReport,
  FurnitureInstance,
  PaletteSwatch,
  RecommendedAddition,
} from '../types.js';
import { lookupItem, requestedItems } from '../catalogLookup.js';
import { resolveEffectiveMode } from './designStandards.js';
import { satOverlap, validateGeometry, type OpeningDef } from '../geometry.js';
import { readReferences, type Reference } from './reference.js';
import { placeReference } from './referenceLayout.js';

type Wall = 'north' | 'south' | 'east' | 'west';

interface ORect {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  angle: number;
}

function toORect(f: {
  position: { x: number; z: number };
  dimensions: { width: number; depth: number };
  rotationY: number;
}): ORect {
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
  const buffer = 0.95;

  for (const op of openings) {
    if (op.type !== 'door') continue;
    if (op.wall === 'south') {
      rects.push({ cx: op.offsetFromCorner + op.width / 2, cz: buffer / 2, hw: op.width / 2 + 0.05, hd: buffer / 2, angle: 0 });
    } else if (op.wall === 'north') {
      rects.push({ cx: op.offsetFromCorner + op.width / 2, cz: roomLength - buffer / 2, hw: op.width / 2 + 0.05, hd: buffer / 2, angle: 0 });
    } else if (op.wall === 'west') {
      rects.push({ cx: buffer / 2, cz: op.offsetFromCorner + op.width / 2, hw: buffer / 2, hd: op.width / 2 + 0.05, angle: 0 });
    } else if (op.wall === 'east') {
      rects.push({ cx: roomWidth - buffer / 2, cz: op.offsetFromCorner + op.width / 2, hw: buffer / 2, hd: op.width / 2 + 0.05, angle: 0 });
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
      rects.push({ cx: op.offsetFromCorner + op.width / 2, cz: buffer / 2, hw: op.width / 2 + 0.05, hd: buffer / 2, angle: 0 });
    } else if (op.wall === 'north') {
      rects.push({ cx: op.offsetFromCorner + op.width / 2, cz: roomLength - buffer / 2, hw: op.width / 2 + 0.05, hd: buffer / 2, angle: 0 });
    } else if (op.wall === 'west') {
      rects.push({ cx: buffer / 2, cz: op.offsetFromCorner + op.width / 2, hw: buffer / 2, hd: op.width / 2 + 0.05, angle: 0 });
    } else if (op.wall === 'east') {
      rects.push({ cx: roomWidth - buffer / 2, cz: op.offsetFromCorner + op.width / 2, hw: buffer / 2, hd: op.width / 2 + 0.05, angle: 0 });
    }
  }
  return rects;
}

function isWithinRoomBounds(
  candidate: { position: { x: number; z: number }; dimensions: { width: number; depth: number }; rotationY: number },
  roomWidth: number,
  roomLength: number,
  padding = 0.02,
): boolean {
  const cos = Math.abs(Math.cos(candidate.rotationY));
  const sin = Math.abs(Math.sin(candidate.rotationY));
  const effW = candidate.dimensions.width * cos + candidate.dimensions.depth * sin;
  const effD = candidate.dimensions.width * sin + candidate.dimensions.depth * cos;

  const minX = candidate.position.x - effW / 2;
  const maxX = candidate.position.x + effW / 2;
  const minZ = candidate.position.z - effD / 2;
  const maxZ = candidate.position.z + effD / 2;

  return minX >= padding && maxX <= roomWidth - padding && minZ >= padding && maxZ <= roomLength - padding;
}

function isRugItem(catalogItemId: string, category: string): boolean {
  return catalogItemId.includes('rug') || (category === 'decor' && catalogItemId.includes('mat'));
}

function canSafelyPlace(
  candidate: FurnitureInstance,
  placedItems: FurnitureInstance[],
  doorRects: ORect[],
  windowRects: ORect[],
  roomWidth: number,
  roomLength: number,
): boolean {
  const isRug = isRugItem(candidate.catalogItemId, candidate.category);
  if (!isWithinRoomBounds(candidate, roomWidth, roomLength, isRug ? 0.02 : 0.04)) {
    return false;
  }

  const cRect = toORect(candidate);

  if (!isRug) {
    for (const dRect of doorRects) {
      if (satOverlap(cRect, dRect)) return false;
    }
  }

  if ((candidate.dimensions.height ?? 0) >= 1.5) {
    for (const wRect of windowRects) {
      if (satOverlap(cRect, wRect)) return false;
    }
  }

  for (const existing of placedItems) {
    if (candidate.supportId === existing.id && (candidate.elevation ?? 0) >= existing.dimensions.height) continue;
    if (isRug || isRugItem(existing.catalogItemId, existing.category)) continue;
    if (satOverlap(cRect, toORect(existing))) return false;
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
  if (s.includes('contemporary') || s.includes('modern') || s.includes('industrial')) {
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

  return [
    { name: 'Warm Ivory', hex: '#F2EBDD' },
    { name: 'Oatmeal Taupe', hex: '#D6CFC4' },
    { name: 'Terracotta Accent', hex: '#B5744C' },
    { name: 'Muted Olive', hex: '#596034' },
  ];
}

/** Rank walls from cleanest (no doors/windows) to most obstructed. */
function rankWalls(openings: OpeningDef[], roomWidth: number, roomLength: number): Wall[] {
  const walls: Wall[] = ['north', 'west', 'east', 'south'];
  const score = (w: Wall): number => {
    const ops = openings.filter((o) => o.wall === w);
    const doorPenalty = ops.filter((o) => o.type === 'door').length * 100;
    const winPenalty = ops.filter((o) => o.type === 'window').length * 20;
    const archPenalty = ops.filter((o) => o.type === 'archway').length * 40;
    const len = w === 'north' || w === 'south' ? roomWidth : roomLength;
    return doorPenalty + winPenalty + archPenalty - len * 0.5;
  };
  return [...walls].sort((a, b) => score(a) - score(b));
}

/** Return rotationY so an item's BACK sits against the given wall. */
function wallBackRotation(wall: Wall): number {
  switch (wall) {
    case 'south':
      return 0;
    case 'north':
      return Math.PI;
    case 'west':
      return -Math.PI / 2;
    case 'east':
      return Math.PI / 2;
  }
}

/** Compute center (x, z) to place an item flush against a wall at a normalized along-wall fraction (0..1). */
function placeAgainstWallPos(
  wall: Wall,
  item: CatalogueItem,
  alongFrac: number,
  roomWidth: number,
  roomLength: number,
  gap = 0.06,
): { x: number; z: number; rotationY: number } {
  const rotationY = wallBackRotation(wall);
  const d = item.dimensions.depth;
  const w = item.dimensions.width;

  if (wall === 'north') {
    const x = Math.max(w / 2 + 0.08, Math.min(roomWidth - w / 2 - 0.08, roomWidth * alongFrac));
    return { x, z: roomLength - d / 2 - gap, rotationY };
  }
  if (wall === 'south') {
    const x = Math.max(w / 2 + 0.08, Math.min(roomWidth - w / 2 - 0.08, roomWidth * alongFrac));
    return { x, z: d / 2 + gap, rotationY };
  }
  if (wall === 'west') {
    const z = Math.max(w / 2 + 0.08, Math.min(roomLength - w / 2 - 0.08, roomLength * alongFrac));
    return { x: d / 2 + gap, z, rotationY };
  }
  // east
  const z = Math.max(w / 2 + 0.08, Math.min(roomLength - w / 2 - 0.08, roomLength * alongFrac));
  return { x: roomWidth - d / 2 - gap, z, rotationY };
}

let nextVariation = 0;

export async function generateLocalDesign(req: GenerateDesignRequest) {
  const replace = resolveEffectiveMode(req) === 'replace';
  const reference = await readReferences(req.images, replace);
  const start = req.variation ?? (replace ? nextVariation++ : 0);
  const primary = generateFallbackDesign(req, start, reference);
  if (!replace) return primary;
  const signature = (design: Design) => JSON.stringify(design.furniture.map(f =>
    [f.catalogItemId, f.position.x, f.position.z, f.rotationY].join(':')).sort());
  const seen = new Set([signature(primary.design)]);
  const alternatives: Design[] = [];
  for (let i = 1; i < 4; i++) {
    // Offer other walls without showing the next Regenerate result early.
    const candidate = generateFallbackDesign(req, start + 20 - i, reference).design;
    const key = signature(candidate);
    if (!candidate.furniture.length || seen.has(key) || validateGeometry(candidate.furniture, req.room).issues.length) continue;
    seen.add(key);
    alternatives.push(candidate);
  }
  return { ...primary, alternatives };
}

export function generateFallbackDesign(req: GenerateDesignRequest, variation = 0, reference?: Reference): {
  design: Design;
  imagesUsed: number;
  model: string;
} {
  const { room, preferences, catalogue } = req;
  const maxItems = preferences.maxFurnitureItems ?? 8;
  const roomType = preferences.roomType.toLowerCase();
  const openings = room.openings as OpeningDef[];

  const doorRects = getDoorClearanceRects(openings, room.width, room.length);
  const windowRects = getWindowClearanceRects(openings, room.width, room.length);
  const rankedWalls = rankWalls(openings, room.width, room.length);

  const enhancing = resolveEffectiveMode(req) === 'enhance';
  const order = enhancing ? 0 : variation % rankedWalls.length;
  rankedWalls.push(...rankedWalls.splice(0, order));
  const windowWalls = new Set(openings.filter(o => o.type === 'window').map(o => o.wall));
  if (/window/i.test(preferences.brief)) rankedWalls.sort((a,b) => Number(windowWalls.has(b)) - Number(windowWalls.has(a)));
  if (/solid wall/i.test(preferences.brief)) rankedWalls.sort((a,b) => Number(windowWalls.has(a)) - Number(windowWalls.has(b)));
  // Stagger furniture combinations and wall rotation so a wall can host
  // several different schemes. A broad foreground favors larger anchors.
  const scheme = (variation + (reference && !reference.broad ? 1 : 0)) % 5;
  const compact = scheme === 1 || scheme === 3;
  const focus = reference?.focus ?? [.5, .38, .57, .62, .45][scheme];
  const anchorFractions = [focus, .5, .35, .65];
  const palette = reference ? [
    {name: 'Walls', hex: reference.wall}, {name: 'Upholstery', hex: reference.fabric},
    {name: 'Floor', hex: reference.floor}, {name: 'Accent', hex: reference.accent},
  ] : resolvePalettes(preferences.style);
  function finish(item: CatalogueItem) {
    if (/^(plant|bath-|kitchen-(fridge|stove)|mirror)/.test(item.id)) return item.defaultColor;
    if (item.category === 'bed' || item.id.startsWith('sofa')) return reference?.fabric ?? palette[scheme % 3].hex;
    if (item.category === 'seating' || item.category === 'decor') return reference?.accent ?? palette[(scheme + 3) % 4].hex;
    if (reference) return item.category === 'lighting' ? reference.accent : reference.floor;
    return item.defaultColor;
  }
  const furniture: FurnitureInstance[] = enhancing ? req.currentFurniture.map(item => {
    const template = catalogue.find(entry => entry.id === item.catalogItemId);
    return { ...item, modelPath: template?.modelPath, isResizable: template?.isResizable ?? false, price: item.price ?? template?.price };
  }) : [];
  let remainingBudget = (preferences.budget ?? Infinity) - furniture.reduce((sum, item) => sum + (item.price ?? 0), 0);

  const reservedIds = new Set<string>();
  function tryAdd(
    item: CatalogueItem | undefined,
    x: number,
    z: number,
    rotationY: number,
    labelSuffix = '',
    customColor?: string,
    support?: FurnitureInstance,
  ): FurnitureInstance | null {
    if (!item || reservedIds.has(item.id) || furniture.length >= maxItems) return null;

    if ((item.price ?? 0) > remainingBudget) return null;

    const instance: FurnitureInstance = {
      id: uuidv4(),
      catalogItemId: item.id,
      name: labelSuffix ? `${item.name} (${labelSuffix})` : item.name,
      category: item.category,
      position: support ? {...support.position} : { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) },
      ...(support && {supportId: support.id, elevation: support.dimensions.height}),
      rotationY: Number(rotationY.toFixed(4)),
      dimensions: { ...item.dimensions },
      modelPath: item.modelPath,
      color: customColor ?? finish(item) ?? '#D6CFC4',
      price: item.price,
      isResizable: item.isResizable ?? false,
    };

    if (canSafelyPlace(instance, furniture, doorRects, windowRects, room.width, room.length)) {
      remainingBudget -= item.price ?? 0;
      if (item.id === 'wall-print') instance.elevation = 1.4;
      furniture.push(instance);
      return instance;
    }
    return null;
  }

  function tryAddOnBestWall(
    item: CatalogueItem | undefined,
    preferredWalls: Wall[],
    alongFracs: number[] = [0.5, 0.3, 0.7],
    gap = 0.06,
    labelSuffix = '',
  ): { item: FurnitureInstance; wall: Wall } | null {
    if (!item) return null;
    for (const wall of preferredWalls) {
      for (const frac of alongFracs) {
        const { x, z, rotationY } = placeAgainstWallPos(wall, item, frac, room.width, room.length, gap);
        const placed = tryAdd(item, x, z, rotationY, labelSuffix);
        if (placed) return { item: placed, wall };
      }
    }
    return null;
  }

  // Catalog lookup helpers
  const byId = (id: string) => catalogue.find((c) => c.id === id);
  const queenBed = byId('bed-queen-01') ?? catalogue.find((c) => c.category === 'bed');
  const kingBed = byId('bed-king-01');
  const nightstand = byId('nightstand-01') ?? catalogue.find((c) => c.id.includes('nightstand'));
  const wardrobe = byId('wardrobe-3door-01') ?? catalogue.find((c) => c.id.includes('wardrobe'));
  const dresser = byId('dresser-01') ?? catalogue.find((c) => c.id.includes('dresser'));
  const bookshelf = byId('bookshelf-tall-01') ?? catalogue.find((c) => c.id.includes('bookshelf'));
  const desk = byId('desk-study-01') ?? catalogue.find((c) => c.id.includes('desk'));
  const deskChair = byId('chair-desk-01') ?? catalogue.find((c) => c.id.includes('chair-desk'));
  const armchair = byId(['armchair-01','spindle-lounge-chair','chaise-lounge-01','ottoman-01','spindle-lounge-chair'][scheme])
    ?? byId('armchair-01') ?? catalogue.find((c) => c.id.includes('armchair'));
  const bench = byId('bench-end-01') ?? catalogue.find((c) => c.id.includes('bench'));
  const sofa3 = byId('sofa-3seat-01') ?? catalogue.find((c) => c.id.includes('sofa'));
  const sofaL = byId('sofa-lshape-01');
  const coffeeTable = (compact ? byId('round-coffee-table-01') : undefined) ?? byId('coffee-table-01') ?? catalogue.find((c) => c.id.includes('coffee-table'));
  const tvConsole = byId('tv-console-01') ?? catalogue.find((c) => c.id.includes('tv-console'));
  const sideTable = byId('side-table-01');
  const diningTable6 = byId('dining-table-01') ?? catalogue.find((c) => c.id.includes('dining-table'));
  const diningTable4 = byId('dining-table-small-01') ?? diningTable6;
  const diningChair = byId('dining-chair-01') ?? catalogue.find((c) => c.id.includes('dining-chair'));
  const sideboard = (compact ? byId('credenza-mcm-01') : undefined) ?? byId('sideboard-01') ?? dresser;
  const floorLamp = byId(['floor-lamp-01','paper-lantern-floor-lamp','lamp-tripod-01','arc-lamp-01','lamp-tripod-01'][scheme])
    ?? byId('floor-lamp-01') ?? catalogue.find((c) => c.category === 'lighting');
  const livingRug = (compact ? byId('rug-rect-01') : undefined) ?? byId('rug-living-01') ?? byId('rug-rect-01') ?? catalogue.find((c) => c.id.includes('rug'));
  const rectRug = byId('rug-rect-01') ?? livingRug;
  const runnerRug = byId('rug-runner-01') ?? rectRug;
  const plant = (compact ? byId('plant-monstera-01') : undefined) ?? byId('plant-fiddle-01') ?? catalogue.find((c) => c.id.includes('plant'));
  const singleBed = byId('bed-single-01') ?? queenBed;
  const kitchenCounter = byId('kitchen-counter-01');
  const kitchenStove = byId('kitchen-stove-01');
  const kitchenFridge = byId('kitchen-fridge-01');
  const kitchenIsland = byId('kitchen-island-01');
  const kitchenPantry = byId('kitchen-pantry-01');
  const barStool = byId('bar-stool-01');
  const bathVanity = byId('bath-vanity-01');
  const bathShower = byId('bath-shower-01');
  const bathTub = byId('bath-tub-01');
  const bathToilet = byId('bath-toilet-01');
  const bathLinen = byId('bath-linen-01');
  const entryConsole = byId('console-entry-01') ?? sideboard;
  const floorMirror = byId('mirror-floor-01');

  let summary = '';
  const notes: string[] = [];

  const requests = requestedItems(preferences.brief);
  for (const request of requests) {
    const item = lookupItem(request.name, roomType, catalogue);
    if (!item) {
      notes.push('No catalog match for “' + request.name + '”.');
      continue;
    }
    let placed = 0;
    if (item.id === 'ceramic-vase') {
      const table = furniture.find(f => f.category === 'table' && !furniture.some(other => other.supportId === f.id));
      if (table && furniture.length < maxItems && (item.price ?? 0) <= remainingBudget) {
        furniture.push({ id: uuidv4(), catalogItemId: item.id, category: item.category, name: item.name, dimensions: item.dimensions,
          position: { ...table.position }, rotationY: 0, supportId: table.id, elevation: table.dimensions.height, price: item.price, color: finish(item), isResizable: false });
        remainingBudget -= item.price ?? 0;
        placed++;
      }
    }
    while (placed < request.count && tryAddOnBestWall(item, rankedWalls, [0.5, 0.25, 0.75, 0.12, 0.88])) placed++;
    notes.push('Added ' + placed + ' of ' + request.count + ' × ' + item.name + '.');
    if (placed < request.count) notes.push(furniture.length >= maxItems ? 'The furniture limit was reached.' :
      (item.price ?? 0) > remainingBudget ? 'The remaining budget is too low for this item.' : 'There is no clear placement for this item.');
  }
  for (const request of requests) {
    const item = lookupItem(request.name, roomType, catalogue);
    if (item) reservedIds.add(item.id);
  }
  const firstMatch = furniture.length;
  const regions = reference?.regions;
  const match = !enhancing && regions && placeReference(req, regions,
    rankedWalls.map(wallBackRotation),
    (piece,x,z,angle,color,support) => tryAdd(piece,x,z,angle,'',
      reference && reference.count > 1 && (piece.id.startsWith('rug-') || piece.category === 'lighting')
        ? reference.accent : color,support),notes);
  if (match && regions) {
    summary = match;
    palette[0].hex = regions.find(r => r.kind === 'wall')?.color ?? palette[0].hex;
    palette[1].hex = furniture[firstMatch].color ?? palette[1].hex;
    palette[2].hex = regions.find(r => r.kind === 'floor')?.color ?? palette[2].hex;
  } else if (enhancing) {
    summary = notes.join(' ') || 'Enter an addition such as “add two chairs” to edit this layout.';
  } else if (roomType.includes('living') || roomType.includes('lounge') || roomType.includes('family')) {
    const screenFree = /\b(?:no|without) (?:a |the )?(?:tv|television)\b|screen[- ]free/i.test(preferences.brief);
    const wantsScreen = !screenFree && /\b(?:tv|television|cinema|movie)\b/i.test(preferences.brief);
    const reading = !wantsScreen && (/\b(?:reading|library)\b/i.test(preferences.brief) || scheme === 2);
    const conversation = !wantsScreen && !reading && (screenFree || scheme === 1 || scheme === 4);
    if (reading || conversation) reservedIds.add('tv-console-01');
    summary = reading ? 'A living room with a reading area, book storage and soft lighting.'
      : conversation ? 'A conversation area with seating grouped around a coffee table.'
      : 'A media lounge arranged around the sofa and TV.';

    const chosenSofa = !compact && !conversation && room.width >= 5 && room.length >= 5 && sofaL ? sofaL : sofa3;
    const floating = scheme === 4 && Math.min(room.width,room.length) >= 5;
    const anchorResult = tryAddOnBestWall(chosenSofa, rankedWalls, anchorFractions, floating ? 1.05 : .08)
      ?? tryAddOnBestWall(sofa3, rankedWalls, anchorFractions, .08)
      ?? tryAddOnBestWall(armchair, rankedWalls, anchorFractions, .08);

    let guestSeats = 0;
    if (anchorResult) {
      const { item: sofaPlaced, wall: sofaWall } = anchorResult;
      const oppositeWall: Record<Wall, Wall> = { north: 'south', south: 'north', east: 'west', west: 'east' };
      const tvWall = oppositeWall[sofaWall];

      // Coffee table in front of sofa
      if (coffeeTable) {
        const dist = sofaPlaced.dimensions.depth / 2 + coffeeTable.dimensions.depth / 2 + 0.45;
        const fx = -Math.sin(sofaPlaced.rotationY);
        const fz = Math.cos(sofaPlaced.rotationY);
        tryAdd(coffeeTable, sofaPlaced.position.x + fx * dist, sofaPlaced.position.z + fz * dist, sofaPlaced.rotationY);
      }

      // Rug centered in conversation zone
      if (livingRug) {
        const fx = -Math.sin(sofaPlaced.rotationY);
        const fz = Math.cos(sofaPlaced.rotationY);
        const rugRot = sofaWall === 'east' || sofaWall === 'west' ? Math.PI / 2 : 0;
        tryAdd(livingRug, sofaPlaced.position.x + fx * 1.1, sofaPlaced.position.z + fz * 1.1, rugRot);
      }

      const otherWalls = [tvWall, ...rankedWalls.filter(w => w !== sofaWall && w !== tvWall)];
      if (conversation && armchair && coffeeTable) {
        const angle = sofaPlaced.rotationY;
        const dist = (sofaPlaced.dimensions.depth + armchair.dimensions.depth)/2 + coffeeTable.dimensions.depth + .9;
        for (const side of [-1, 1]) {
          const offset = side * (armchair.dimensions.width/2 + .15);
          const x = sofaPlaced.position.x - Math.sin(angle)*dist + Math.cos(angle)*offset;
          const z = sofaPlaced.position.z + Math.cos(angle)*dist + Math.sin(angle)*offset;
          if (tryAdd(armchair, x, z, angle + Math.PI - side * .14)) guestSeats++;
        }
      } else if (reading) {
        const shelf = tryAddOnBestWall(bookshelf, otherWalls, [.26,.74,.5]);
        if (shelf) {
          reservedIds.add(shelf.item.catalogItemId);
          const corner = [shelf.wall, ...otherWalls.filter(w => w !== shelf.wall)];
          const chair = byId('chaise-lounge-01') ?? armchair;
          if (tryAddOnBestWall(chair, corner, [.62,.38], .32)) guestSeats++;
          const light = tryAddOnBestWall(floorLamp, corner, [.45,.82,.18], .16);
          if (light) reservedIds.add(light.item.catalogItemId);
        }
      } else if (tvConsole) {
        tryAddOnBestWall(tvConsole, otherWalls, anchorFractions, .06);
      }
      notes.push(sofaPlaced.name + ' along the ' + sofaWall + ' side of the room.');
    }

    // Accent armchair angled toward center
    if (armchair && !guestSeats) {
      const cx = room.width / 2;
      const cz = room.length / 2;
      const candidates = [
        { x: room.width * 0.25, z: room.length * 0.5 },
        { x: room.width * 0.75, z: room.length * 0.5 },
        { x: room.width * 0.5, z: room.length * 0.28 },
      ];
      for (const c of candidates) {
        const angleToCenter = Math.atan2(-(cx - c.x), cz - c.z);
        if (tryAdd(armchair, c.x, c.z, angleToCenter)) break;
      }
    }

    // Side table, lamp, bookshelf, plant
    if (scheme === 2 || scheme === 4) tryAddOnBestWall(plant, rankedWalls, [.82,.18], .1);
    if (sideTable && scheme !== 3) {
      tryAddOnBestWall(sideTable, rankedWalls, [0.2, 0.8], 0.08);
    }
    if (floorLamp) {
      tryAddOnBestWall(floorLamp, rankedWalls, [0.15, 0.85], 0.12);
    }
    if (bookshelf && scheme !== 1) {
      tryAddOnBestWall(bookshelf, rankedWalls, [0.82, 0.18, 0.5], 0.06);
    }
    if (plant && scheme !== 2 && scheme !== 4) {
      tryAddOnBestWall(plant, rankedWalls, [0.12, 0.88, 0.22], 0.1);
    }
  } else if (roomType.includes('dining')) {
    summary = `A balanced ${preferences.style} dining room centered on a gathering table with perimeter serving clearance.`;
    notes.push('Dining table centered in the clearest floor zone with chairs facing inward.');
    notes.push('Sideboard positioned along a clean perimeter wall for serving convenience.');

    const table = !compact && room.width >= 4.8 && room.length >= 4.8 ? diningTable6 : diningTable4;
    const rotateTable = Math.abs(room.length - room.width) <= .8 ? order % 2 === 1 : room.length > room.width;
    const tx = room.width * (.5 + (focus - .5) * .45);
    const tz = room.length / 2;
    if (table) {
      const tRot = rotateTable ? Math.PI / 2 : 0;
      const placedTable = tryAdd(table, tx, tz, tRot);

      if (placedTable && diningChair) {
        if (!rotateTable) {
          // Chairs on South (facing North = 0) and North (facing South = Math.PI)
          const chairOffsetZ = table.dimensions.depth / 2 + diningChair.dimensions.depth / 2 + 0.08;
          tryAdd(diningChair, tx - 0.55, tz - chairOffsetZ, 0, 'S1');
          tryAdd(diningChair, tx + 0.55, tz - chairOffsetZ, 0, 'S2');
          tryAdd(diningChair, tx - 0.55, tz + chairOffsetZ, Math.PI, 'N1');
          tryAdd(diningChair, tx + 0.55, tz + chairOffsetZ, Math.PI, 'N2');
        } else {
          // Chairs on West (facing East = -Math.PI/2) and East (facing West = Math.PI/2)
          const chairOffsetX = table.dimensions.depth / 2 + diningChair.dimensions.depth / 2 + 0.08;
          tryAdd(diningChair, tx - chairOffsetX, tz - 0.55, -Math.PI / 2, 'W1');
          tryAdd(diningChair, tx - chairOffsetX, tz + 0.55, -Math.PI / 2, 'W2');
          tryAdd(diningChair, tx + chairOffsetX, tz - 0.55, Math.PI / 2, 'E1');
          tryAdd(diningChair, tx + chairOffsetX, tz + 0.55, Math.PI / 2, 'E2');
        }
      }
    }

    if (livingRug) {
      tryAdd(livingRug, tx, tz, rotateTable ? Math.PI / 2 : 0);
    }
    if (sideboard) {
      tryAddOnBestWall(sideboard, rankedWalls, [0.5, 0.3, 0.7], 0.06);
    }
    if (plant) {
      tryAddOnBestWall(plant, rankedWalls, [0.12, 0.88], 0.1);
    }
  } else if (roomType.includes('office') || roomType.includes('study') || roomType.includes('work')) {
    summary = `A focused ${preferences.style} workspace designed for ergonomics, natural light, and clutter-free circulation.`;
    notes.push('Writing desk placed against an unobstructed wall with chair facing directly into the desk.');
    function workstation(walls: Wall[]) {
      const placed = tryAddOnBestWall(desk, walls, anchorFractions, .08);
      if (placed && deskChair) {
        const d = placed.item;
        const dist = d.dimensions.depth / 2 + deskChair.dimensions.depth / 2 + .14;
        tryAdd(deskChair, d.position.x - Math.sin(d.rotationY) * dist,
          d.position.z + Math.cos(d.rotationY) * dist, (d.rotationY + Math.PI) % (2 * Math.PI));
      }
      return placed;
    }
    const deskRes = workstation(rankedWalls);
    const secondaryWalls = rankedWalls.filter(w => w !== deskRes?.wall);
    if (scheme === 2 && deskRes && furniture.length + 2 <= maxItems && desk && deskChair
      && remainingBudget >= (desk.price ?? 0) + (deskChair.price ?? 0)
      && workstation(secondaryWalls)) {
      notes.push('A second desk provides space for shared work.');
    }
    tryAddOnBestWall(scheme === 3 ? sideboard ?? bookshelf : bookshelf, secondaryWalls);
    if (rectRug) {
      tryAdd(rectRug, room.width / 2, room.length / 2, 0);
    }
    if (armchair) {
      const oppWalls = rankedWalls.filter((w) => w !== deskRes?.wall);
      tryAddOnBestWall(armchair, oppWalls, [0.22, 0.78], 0.25);
    }
    if (floorLamp) {
      tryAddOnBestWall(floorLamp, rankedWalls, [0.15, 0.85], 0.12);
    }
    if (plant) {
      tryAddOnBestWall(plant, rankedWalls, [0.88, 0.12], 0.1);
    }
  } else if (roomType.includes('kitchen')) {
    summary = `A functional ${preferences.style} kitchen organized around an ergonomic work triangle and generous prep clearances.`;
    notes.push('Counter, range oven, and refrigerator sit flush against perimeter walls with clear work aisles.');
    if (kitchenCounter) tryAddOnBestWall(kitchenCounter, rankedWalls, anchorFractions, 0.05);
    if (kitchenStove) tryAddOnBestWall(kitchenStove, rankedWalls, [0.78, 0.22], 0.05);
    if (kitchenFridge) tryAddOnBestWall(kitchenFridge, rankedWalls, [0.18, 0.82], 0.05);
    if (kitchenPantry) tryAddOnBestWall(kitchenPantry, rankedWalls, [0.5, 0.25, 0.75], 0.05);
    if (compact) tryAddOnBestWall(byId('bar-cart-01'), rankedWalls);
    if (!compact && kitchenIsland && room.width >= 4.2 && room.length >= 4.0) {
      const islandRes = tryAdd(kitchenIsland, room.width / 2, room.length / 2, 0);
      if (islandRes && barStool) {
        const iy = islandRes.position.z + kitchenIsland.dimensions.depth / 2 + barStool.dimensions.depth / 2 + 0.1;
        tryAdd(barStool, islandRes.position.x - 0.55, iy, Math.PI, 'S1');
        tryAdd(barStool, islandRes.position.x + 0.55, iy, Math.PI, 'S2');
      }
    }
    if (runnerRug) tryAdd(runnerRug, room.width / 2, room.length / 2, 0);
  } else if (roomType.includes('bath')) {
    summary = `A spa-inspired ${preferences.style} bathroom with moisture-safe clearances around every fixture.`;
    notes.push('Vanity, shower, and toilet are wall-anchored with comfortable front access.');
    if (bathShower) tryAddOnBestWall(bathShower, rankedWalls, [0.2, 0.8], 0.05);
    if (bathVanity) tryAddOnBestWall(bathVanity, rankedWalls, [0.55, 0.45], 0.05);
    if (bathToilet) tryAddOnBestWall(bathToilet, rankedWalls, [0.85, 0.15], 0.05);
    if (!compact && bathTub && room.width >= 3.5 && room.length >= 3.5) {
      tryAddOnBestWall(bathTub, rankedWalls, [0.5, 0.3, 0.7], 0.08);
    }
    if (bathLinen) tryAddOnBestWall(bathLinen, rankedWalls, [0.15, 0.85], 0.05);
    if (plant) tryAddOnBestWall(plant, rankedWalls, [0.9, 0.1], 0.1);
  } else if (roomType.includes('kid')) {
    summary = `A playful yet organized ${preferences.style} kids room balancing sleep, study, and open play floor space.`;
    notes.push('Single bed anchored against a solid wall; study desk positioned for clear chair pull-back.');
    const bedRes = tryAddOnBestWall(singleBed, rankedWalls, [reference?.focus ?? (compact ? .72 : .28), .28, .72, .5], 0.06);
    if (bedRes && nightstand) {
      const b = bedRes.item;
      const rx = Math.cos(b.rotationY);
      const rz = Math.sin(b.rotationY);
      const offset = b.dimensions.width / 2 + nightstand.dimensions.width / 2 + 0.12;
      tryAdd(nightstand, b.position.x + rx * offset, b.position.z + rz * offset, b.rotationY);
    }
    const otherWalls = rankedWalls.filter((w) => w !== bedRes?.wall);
    const deskRes = tryAddOnBestWall(desk, otherWalls, [0.5, 0.35, 0.65], 0.08);
    if (deskRes && deskChair) {
      const d = deskRes.item;
      const fx = -Math.sin(d.rotationY);
      const fz = Math.cos(d.rotationY);
      const dist = d.dimensions.depth / 2 + deskChair.dimensions.depth / 2 + 0.14;
      tryAdd(deskChair, d.position.x + fx * dist, d.position.z + fz * dist, (d.rotationY + Math.PI) % (Math.PI * 2));
    }
    if (bookshelf) tryAddOnBestWall(bookshelf, otherWalls, [0.82, 0.18], 0.06);
    if (wardrobe) tryAddOnBestWall(wardrobe, rankedWalls, [0.5, 0.3, 0.7], 0.06);
    if (rectRug) tryAdd(rectRug, room.width / 2, room.length / 2, 0);
    if (floorLamp) tryAddOnBestWall(floorLamp, rankedWalls, [0.14, 0.86], 0.12);
  } else if (roomType.includes('entry') || roomType.includes('foyer')) {
    summary = `A welcoming ${preferences.style} entryway with a clear sightline and anchored console focal point.`;
    notes.push('Console table and floor mirror sit clear of the main door swing.');
    if (entryConsole) tryAddOnBestWall(entryConsole, rankedWalls, anchorFractions, 0.06);
    if (floorMirror) tryAddOnBestWall(floorMirror, rankedWalls, [0.22, 0.78], 0.06);
    if (bench) tryAddOnBestWall(bench, rankedWalls, [0.75, 0.25], 0.06);
    if (runnerRug) tryAdd(runnerRug, room.width / 2, room.length / 2, 0);
    if (plant) tryAddOnBestWall(plant, rankedWalls, [0.88, 0.12], 0.1);
  } else {
    // ── BEDROOM (DEFAULT) ──
    summary = `A serene ${preferences.style} bedroom anchored with the headboard against a solid wall and bilateral bedside access.`;
    notes.push('Bed headboard is anchored flush against the cleanest perimeter wall away from doors.');
    notes.push('Nightstands flank both sides of the bed with 0.9m door clearance preserved.');

    const chosenBed = !compact && room.width >= 5.2 && room.length >= 5.2 && kingBed ? kingBed : queenBed;
    const bedRes = tryAddOnBestWall(chosenBed, rankedWalls, anchorFractions, .06)
      ?? tryAddOnBestWall(queenBed, rankedWalls, anchorFractions, .06)
      ?? tryAddOnBestWall(singleBed, rankedWalls, anchorFractions, .06);

    if (bedRes) {
      const b = bedRes.item;
      const bw = bedRes.wall;

      // Nightstands flanking the bed along the same wall
      if (nightstand) {
        const halfWidths = (b.dimensions.width + nightstand.dimensions.width) / 2;
        // Right/left vector along wall
        const rx = Math.cos(b.rotationY);
        const rz = Math.sin(b.rotationY);
        const nsPos = placeAgainstWallPos(bw, nightstand, 0.5, room.width, room.length, 0.06);
        const depthShiftX = bw === 'west' || bw === 'east' ? nsPos.x : b.position.x;
        const depthShiftZ = bw === 'north' || bw === 'south' ? nsPos.z : b.position.z;

        for (const side of [-1, 1]) {
          // Keep a bedside surface when the wider gap would push it through a wall.
          for (const gap of [0.14, 0.06]) {
            const offset = side * (halfWidths + gap);
            if (tryAdd(nightstand, depthShiftX + rx * offset, depthShiftZ + rz * offset,
              b.rotationY, side < 0 ? 'L' : 'R')) break;
          }
        }
      }

      // Rug centered under lower half of bed
      if (rectRug) {
        const fx = -Math.sin(b.rotationY);
        const fz = Math.cos(b.rotationY);
        const rugRot = bw === 'west' || bw === 'east' ? Math.PI / 2 : 0;
        tryAdd(rectRug, b.position.x + fx * 0.45, b.position.z + fz * 0.45, rugRot);
      }

      // End-of-bed bench
      if (bench && !compact && scheme !== 2) {
        const fx = -Math.sin(b.rotationY);
        const fz = Math.cos(b.rotationY);
        const dist = b.dimensions.depth / 2 + bench.dimensions.depth / 2 + 0.18;
        tryAdd(bench, b.position.x + fx * dist, b.position.z + fz * dist, b.rotationY);
      }

      // Wardrobe & Dresser on secondary walls
      const otherWalls = rankedWalls.filter((w) => w !== bw);
      if (wardrobe) {
        tryAddOnBestWall(wardrobe, otherWalls, [0.5, 0.35, 0.65], 0.06);
      }
      if (compact || scheme === 2) tryAddOnBestWall(armchair, otherWalls, [.22, .78], .2);
      tryAddOnBestWall(compact ? bookshelf : dresser, otherWalls, [0.5, 0.72, 0.28], 0.06);
    }

    if (floorLamp) {
      tryAddOnBestWall(floorLamp, rankedWalls, [0.14, 0.86], 0.12);
    }
    if (plant) {
      tryAddOnBestWall(plant, rankedWalls, [0.86, 0.14], 0.1);
    }
  }

  // Fill up to maxItems with collision-free accent/functional pieces when user asks for more
  if (!enhancing && !match && furniture.length < maxItems) {
    const fillerPool = [
      ...(compact ? [plant, floorLamp, sideTable, armchair] : [armchair, sideTable, floorLamp, plant]),
      floorMirror,
      bookshelf,
      bench,
      ...catalogue.filter((c) => ['lighting', 'decor', 'seating', 'storage', 'table'].includes(c.category)
        && !/^(ceramic-vase|table-lamp|curtain-|rug-)/.test(c.id)),
    ].filter((item, idx, arr): item is CatalogueItem => Boolean(item) && arr.indexOf(item) === idx);

    const wallPositions = [0.12, 0.22, 0.34, 0.48, 0.62, 0.76, 0.88];
    for (let pass = 0; pass < 3 && furniture.length < maxItems; pass++) {
      for (const candidate of fillerPool) {
        if (furniture.length >= maxItems) break;
        if (pass === 0 && furniture.some(f => f.catalogItemId === candidate.id)) continue;
        tryAddOnBestWall(candidate, rankedWalls, wallPositions, 0.1 + pass * 0.25);
      }
    }
  }

  if (!enhancing && !furniture.length) {
    for (const item of catalogue) {
      if (tryAdd(item, room.width / 2, room.length / 2, 0)) break;
    }
  }

  if (reference && !match) {
    notes.unshift(enhancing
      ? 'Matched the reference palette to new pieces only. Choose “Design the whole room” to change finishes and placement.'
      : reference.regions
        ? 'No matching main piece could be placed for this room type. Used photo colors and a suggested layout.'
        : 'Used photo colors only. Local furniture recognition is unavailable or no room photo was provided.');
    if (!enhancing) summary = 'Color match only. ' + summary;
  }
  if (req.images.length > (reference?.count ?? 0)) notes.push('Some photos could not be read. Try a smaller JPEG, PNG or WebP.');
  return {
    design: {
      styleName: preferences.style || 'Warm Minimalist',
      summary: summary || `A balanced ${preferences.roomType} arrangement optimizing spatial circulation.`,
      palette,
      ...(reference && !enhancing && { roomColors: {
        walls: {north: palette[0].hex, south: palette[0].hex, east: palette[0].hex, west: palette[0].hex},
        floor: palette[2].hex,
      }}),
      furniture,
      designNotes: notes,
    },
    imagesUsed: reference?.count ?? 0,
    model: match ? 'RoomWise · SegFormer B0' : 'RoomWise Deterministic Layout Engine',
  };
}

export function generateFallbackSuggestions(
  req: SuggestDesignRequest,
  geometryIssues: string[],
): DesignSuggestionReport {
  const { room, currentFurniture, preferences, catalogue } = req;
  const suggestions: DesignSuggestionItem[] = [];
  const strengths: string[] = [];
  const recommendedAdditions: RecommendedAddition[] = [];

  if (geometryIssues.length > 0) {
    for (const issue of geometryIssues.slice(0, 3)) {
      suggestions.push({
        category: issue.toLowerCase().includes('door') || issue.toLowerCase().includes('window') ? 'circulation' : 'layout',
        priority: 'high',
        title: 'Resolve spatial clearance issue',
        detail: issue,
      });
    }
  } else if (currentFurniture.length > 0) {
    strengths.push('All placed furniture fits within room bounds with clear door swing and window access.');
  }

  if (currentFurniture.length === 0) {
    suggestions.push({
      category: 'furniture',
      priority: 'high',
      title: 'Start with an anchor piece',
      detail: `Your ${room.width}m × ${room.length}m ${preferences.roomType} has no furniture yet. Place your primary piece against a solid wall away from doors, or click "Generate Layout" for a full starting plan.`,
    });
  } else {
    const hasLighting = currentFurniture.some((f) => f.category === 'lighting');
    const hasRug = currentFurniture.some((f) => f.catalogItemId.includes('rug'));
    const hasPlant = currentFurniture.some((f) => f.catalogItemId.includes('plant'));

    if (!hasLighting) {
      const lamp = catalogue.find((c) => c.category === 'lighting');
      suggestions.push({
        category: 'lighting',
        priority: 'medium',
        title: 'Add layered warm lighting',
        detail: 'No lighting fixture is currently placed. Adding a floor lamp or table lamp in a corner softens shadows and defines zones.',
      });
      if (lamp) {
        recommendedAdditions.push({ catalogItemId: lamp.id, name: lamp.name, reason: 'Provides warm ambient lighting without taking much floor space.' });
      }
    } else {
      strengths.push('Includes dedicated lighting to balance natural window light.');
    }

    if (!hasRug) {
      const rug = catalogue.find((c) => c.id.includes('rug'));
      suggestions.push({
        category: 'color',
        priority: 'medium',
        title: 'Anchor the zone with a floor rug',
        detail: 'An area rug visually groups your main furniture pieces and adds warmth against the floor.',
      });
      if (rug) {
        recommendedAdditions.push({ catalogItemId: rug.id, name: rug.name, reason: 'Anchors seating or sleeping zones and unifies the palette.' });
      }
    } else {
      strengths.push('Area rug helps visually anchor the main furniture zone.');
    }

    if (!hasPlant) {
      const plant = catalogue.find((c) => c.id.includes('plant'));
      if (plant) {
        recommendedAdditions.push({ catalogItemId: plant.id, name: plant.name, reason: 'Brings organic texture and vertical height to an empty corner.' });
      }
    }

    // Check orientation of beds/sofas/wardrobes near walls
    for (const item of currentFurniture) {
      const nearNorth = item.position.z + item.dimensions.depth / 2 > room.length - 0.35;
      const nearSouth = item.position.z - item.dimensions.depth / 2 < 0.35;
      const backOrientedItems = ['bed', 'storage', 'seating'];
      if (backOrientedItems.includes(item.category) && !item.catalogItemId.includes('ottoman') && !item.catalogItemId.includes('bench')) {
        if (nearNorth && Math.abs(Math.cos(item.rotationY) - 1) < 0.2) {
          suggestions.push({
            category: 'orientation',
            priority: 'high',
            title: `Rotate "${item.name}" to face into the room`,
            detail: `"${item.name}" is near the North wall but facing away from the room center. Rotating it 180° will place its back flush against the North wall.`,
          });
        } else if (nearSouth && Math.abs(Math.cos(item.rotationY) + 1) < 0.2) {
          suggestions.push({
            category: 'orientation',
            priority: 'high',
            title: `Rotate "${item.name}" to face North`,
            detail: `"${item.name}" is near the South wall with its front facing the wall. Rotate it so its back rests against the South wall.`,
          });
        }
      }
    }
  }

  if (req.question && req.question.trim().length > 0) {
    suggestions.unshift({
      category: 'layout',
      priority: 'medium',
      title: 'Response to your question',
      detail: `For your ${room.width}m × ${room.length}m ${preferences.roomType} (${preferences.style}): keep at least 0.8m–0.9m clear around doors and main walkways, place tall storage away from windows, and orient primary seating or beds with their backs to solid walls.`,
    });
  }

  const penalty = geometryIssues.length * 1.5 + suggestions.filter((s) => s.priority === 'high').length * 0.8;
  const overallScore = Math.max(3, Math.min(9.5, Number((9.2 - penalty).toFixed(1))));

  return {
    overallScore,
    headline:
      geometryIssues.length === 0 && currentFurniture.length > 0
        ? `Solid ${preferences.style} foundation with a few easy upgrades.`
        : `Your ${preferences.roomType} has clear opportunities to improve flow and balance.`,
    strengths: strengths.length > 0 ? strengths : ['Clean room proportions with good potential for zoning.'],
    suggestions,
    recommendedAdditions: recommendedAdditions.slice(0, 3),
  };
}
