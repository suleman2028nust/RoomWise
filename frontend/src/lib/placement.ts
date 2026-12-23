import type { FurnitureInstance as Item, RoomDimensions, RoomOpening } from '@/types/roomwise';
import { isFloorCovering, satOverlap, toORect, validateGeometry } from '../../../backend/src/geometry';

type Space = { room: RoomDimensions; openings: RoomOpening[]; furniture: Item[] };

function intersects(a: Item, b: Item) {
  if (isFloorCovering(a.catalogItemId, a.category) !== isFloorCovering(b.catalogItemId, b.category)) return false;
  const bottomA = a.elevation ?? 0;
  const bottomB = b.elevation ?? 0;
  if (bottomA >= bottomB + b.dimensions.height || bottomB >= bottomA + a.dimensions.height) return false;
  return satOverlap(toORect(a), toORect(b));
}

export function hasOverlap(items: Item[]) {
  return items.some((a, i) => items.some((b, j) => j < i && intersects(a, b)));
}

export function placementError(item: Item, space: Space) {
  const {room, furniture, openings} = space;
  const rect = toORect(item);
  const c = Math.abs(Math.cos(rect.angle)), s = Math.abs(Math.sin(rect.angle));
  const halfX = rect.hw * c + rect.hd * s;
  const halfZ = rect.hw * s + rect.hd * c;
  if (rect.cx < halfX - 1e-6 || rect.cz < halfZ - 1e-6 ||
      rect.cx + halfX > room.width + 1e-6 || rect.cz + halfZ > room.length + 1e-6 ||
      (item.elevation ?? 0) + item.dimensions.height > room.height + 1e-6) {
    return `${item.name} would extend outside the room.`;
  }
  const blocker = furniture.find(other => other.id !== item.id && intersects(item, other));
  if (blocker) return `${item.name} would overlap ${blocker.name}.`;
  return validateGeometry([item], {...room, openings}).issues[0]?.description;
}

// Search outwards from the requested spot. Keep mounted pieces on their wall.
export function findSpace(item: Item, space: Space): Item | undefined {
  if (!placementError(item, space)) return item;
  if (item.supportId) return;
  const {width, length} = space.room;
  const mounted = item.catalogItemId === 'wall-print' || item.catalogItemId.includes('curtain');
  const alongX = Math.abs(Math.cos(item.rotationY)) > 0.5;
  const step = Math.max(0.1, Math.max(width, length) / 150);
  const {x, z} = item.position;
  const limit = Math.ceil(Math.max(width, length) / step);
  for (let ring = 1; ring <= limit; ring++) {
    for (let i = 0; i <= ring * 2; i++) {
      const offset = (i % 2 ? -1 : 1) * Math.ceil(i / 2);
      for (const [dx, dz] of [[ring,offset],[-ring,offset],[offset,ring],[offset,-ring]]) {
        if (mounted && (alongX ? dz : dx) !== 0) continue;
        const position = {x: x + dx * step, z: z + dz * step};
        if (position.x < 0 || position.z < 0 || position.x > width || position.z > length) continue;
        const candidate = {...item, position};
        if (!placementError(candidate, space)) return candidate;
      }
    }
  }
}

export function separateFurniture(space: Space) {
  const placed: Item[] = [];
  // Keep larger pieces in place first, then move their accessories with them.
  const area = (f: Item) => f.dimensions.width * f.dimensions.depth;
  const sorted = [...space.furniture].sort((a,b) =>
    Number(!!a.supportId) - Number(!!b.supportId) || area(b) - area(a));
  // Reserve unaffected footprints before searching so a relocated wardrobe
  // cannot displace a nightstand that already fits next to the bed.
  const pending: Item[] = [];
  for (const item of sorted) {
    if (item.supportId || placed.some(other => intersects(item, other))) pending.push(item);
    else placed.push(item);
  }
  for (const item of pending) {
    const parent = placed.find(f => f.id === item.supportId);
    const candidate = parent ? {...item, position: parent.position, elevation: parent.dimensions.height} : item;
    const result = placed.some(other => intersects(candidate, other))
      ? findSpace(candidate, {...space, furniture: placed}) : candidate;
    if (!result) return;
    placed.push(result);
  }
  return space.furniture.map(item => placed.find(f => f.id === item.id)!);
}
