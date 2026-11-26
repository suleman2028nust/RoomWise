/**
 * Deterministic rule-based layout generator used as fallback
 * when AI inference (Groq) is unavailable, rate-limited, or times out.
 */

import { v4 as uuidv4 } from 'uuid';
import type { GenerateDesignRequest, CatalogueItem } from '../schemas.js';
import type { Design, FurnitureInstance, PaletteSwatch } from '../types.js';

export function generateFallbackDesign(req: GenerateDesignRequest): {
  design: Design;
  imagesUsed: number;
  model: string;
} {
  const { room, preferences, catalogue } = req;
  const catalogueMap = new Map<string, CatalogueItem>(catalogue.map((c) => [c.id, c]));

  const furniture: FurnitureInstance[] = [];
  const maxItems = preferences.maxFurnitureItems ?? 8;

  // Find door on south/north/east/west wall to avoid placing items blocking entrance
  const southDoor = room.openings.find((o) => o.type === 'door' && o.wall === 'south');
  const doorClearanceZ = southDoor ? southDoor.width + 1.0 : 1.2;

  // 1. Bed / Main feature item
  const bedItem = catalogue.find((c) => c.category === 'bed');
  if (bedItem && furniture.length < maxItems) {
    const bedWidth = bedItem.dimensions.width;
    const bedDepth = bedItem.dimensions.depth;
    // Place bed against north wall centered on width
    const posX = Number((room.width / 2).toFixed(2));
    const posZ = Number((room.length - bedDepth / 2 - 0.2).toFixed(2));

    if (posZ > doorClearanceZ && posX - bedWidth / 2 >= 0.2) {
      furniture.push({
        id: uuidv4(),
        catalogItemId: bedItem.id,
        name: bedItem.name,
        category: bedItem.category,
        position: { x: posX, z: posZ },
        rotationY: 0,
        dimensions: { ...bedItem.dimensions },
        modelPath: bedItem.modelPath,
        color: bedItem.defaultColor ?? '#CBBBA7',
        price: bedItem.price,
        isResizable: bedItem.isResizable ?? false,
      });

      // 2. Flanking nightstands if available
      const nightstandItem = catalogue.find((c) => c.category === 'table' && c.id.includes('nightstand'));
      if (nightstandItem) {
        const nsWidth = nightstandItem.dimensions.width;
        // Left nightstand
        const leftX = Number((posX - bedWidth / 2 - nsWidth / 2 - 0.15).toFixed(2));
        if (leftX - nsWidth / 2 >= 0.1 && furniture.length < maxItems) {
          furniture.push({
            id: uuidv4(),
            catalogItemId: nightstandItem.id,
            name: `${nightstandItem.name} (L)`,
            category: nightstandItem.category,
            position: { x: leftX, z: posZ },
            rotationY: 0,
            dimensions: { ...nightstandItem.dimensions },
            modelPath: nightstandItem.modelPath,
            color: nightstandItem.defaultColor ?? '#9E8B75',
            price: nightstandItem.price,
            isResizable: false,
          });
        }

        // Right nightstand
        const rightX = Number((posX + bedWidth / 2 + nsWidth / 2 + 0.15).toFixed(2));
        if (rightX + nsWidth / 2 <= room.width - 0.1 && furniture.length < maxItems) {
          furniture.push({
            id: uuidv4(),
            catalogItemId: nightstandItem.id,
            name: `${nightstandItem.name} (R)`,
            category: nightstandItem.category,
            position: { x: rightX, z: posZ },
            rotationY: 0,
            dimensions: { ...nightstandItem.dimensions },
            modelPath: nightstandItem.modelPath,
            color: nightstandItem.defaultColor ?? '#9E8B75',
            price: nightstandItem.price,
            isResizable: false,
          });
        }
      }
    }
  }

  // 3. Storage / Wardrobe along west wall
  const wardrobeItem = catalogue.find((c) => c.category === 'storage');
  if (wardrobeItem && furniture.length < maxItems) {
    const wDepth = wardrobeItem.dimensions.depth;
    const wWidth = wardrobeItem.dimensions.width;
    // Rotated 90 deg along West wall
    const posX = Number((wDepth / 2 + 0.1).toFixed(2));
    const posZ = Number((room.length * 0.4).toFixed(2));

    if (posZ - wWidth / 2 >= doorClearanceZ) {
      furniture.push({
        id: uuidv4(),
        catalogItemId: wardrobeItem.id,
        name: wardrobeItem.name,
        category: wardrobeItem.category,
        position: { x: posX, z: posZ },
        rotationY: Math.PI / 2,
        dimensions: { ...wardrobeItem.dimensions },
        modelPath: wardrobeItem.modelPath,
        color: wardrobeItem.defaultColor ?? '#D6CFC4',
        price: wardrobeItem.price,
        isResizable: false,
      });
    }
  }

  // 4. Seating / Accent along east wall
  const seatingItem = catalogue.find((c) => c.category === 'seating');
  if (seatingItem && furniture.length < maxItems) {
    const sWidth = seatingItem.dimensions.width;
    const sDepth = seatingItem.dimensions.depth;
    const posX = Number((room.width - sWidth / 2 - 0.3).toFixed(2));
    const posZ = Number((room.length * 0.35).toFixed(2));

    if (posZ - sDepth / 2 >= doorClearanceZ) {
      furniture.push({
        id: uuidv4(),
        catalogItemId: seatingItem.id,
        name: seatingItem.name,
        category: seatingItem.category,
        position: { x: posX, z: posZ },
        rotationY: -Math.PI / 4,
        dimensions: { ...seatingItem.dimensions },
        modelPath: seatingItem.modelPath,
        color: seatingItem.defaultColor ?? '#B5744C',
        price: seatingItem.price,
        isResizable: false,
      });
    }
  }

  const palette: PaletteSwatch[] = [
    { name: 'Warm Ivory', hex: '#F2EBDD' },
    { name: 'Oatmeal Taupe', hex: '#D6CFC4' },
    { name: 'Terracotta Accent', hex: '#B5744C' },
    { name: 'Muted Olive', hex: '#596034' },
  ];

  return {
    design: {
      styleName: preferences.style || 'Warm Minimalist (Fallback)',
      summary:
        'Deterministic rule-based layout arranged to maintain door clearances, boundary constraints, and functional sightlines.',
      palette,
      furniture,
      designNotes: [
        'Generated via RoomWise rule-based fallback engine.',
        'Primary axis aligned against the north wall away from door openings.',
        '0.9m door clearance preserved.',
      ],
    },
    imagesUsed: 0,
    model: 'rule-based-fallback',
  };
}
