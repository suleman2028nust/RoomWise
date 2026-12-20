import type { Mesh, Raycaster } from 'three';
import type { RoomDimensions, WallOrientation } from '@/types/roomwise';

export interface WallTarget {
  wall: WallOrientation;
  along: number;
}

export function nearestWall(room: RoomDimensions, x: number, z: number): WallTarget {
  const candidates = [
    { wall: 'south', distance: Math.abs(z), along: x },
    { wall: 'north', distance: Math.abs(room.length-z), along: x },
    { wall: 'west', distance: Math.abs(x), along: z },
    { wall: 'east', distance: Math.abs(room.width-x), along: z },
  ] as const;
  return candidates.reduce((closest, next) => next.distance < closest.distance ? next : closest);
}

export function pickOpeningTarget(
  raycaster: Raycaster,
  walls: ReadonlyMap<WallOrientation, Mesh[]>,
  room: RoomDimensions,
): WallTarget | undefined {
  let target: WallTarget | undefined;
  let distance = Infinity;
  for (const [wall, pieces] of walls) {
    const hit = raycaster.intersectObjects(pieces.filter(piece => piece.visible), false)[0];
    if (!hit || hit.distance >= distance) continue;
    distance = hit.distance;
    target = { wall, along: wall === 'north' || wall === 'south' ? hit.point.x : hit.point.z };
  }
  if (target) return target;

  const { origin, direction } = raycaster.ray;
  if (direction.y >= 0) return;
  const travel = -origin.y / direction.y;
  const x = origin.x + travel * direction.x;
  const z = origin.z + travel * direction.z;
  if (x < -.1 || z < -.1 || x > room.width + .1 || z > room.length + .1) return;
  return nearestWall(room, x, z);
}

export function clampPositionToRoom(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotationY: number,
  roomWidth: number,
  roomLength: number,
): { x: number; z: number } {
  const hw = width / 2;
  const hd = depth / 2;
  const cosR = Math.cos(rotationY);
  const sinR = Math.sin(rotationY);
  const effHalfW = Math.abs(hw * cosR) + Math.abs(hd * sinR);
  const effHalfD = Math.abs(hw * sinR) + Math.abs(hd * cosR);

  const clampedX =
    effHalfW * 2 >= roomWidth
      ? roomWidth / 2
      : Math.max(effHalfW, Math.min(roomWidth - effHalfW, x));
  const clampedZ =
    effHalfD * 2 >= roomLength
      ? roomLength / 2
      : Math.max(effHalfD, Math.min(roomLength - effHalfD, z));

  return {
    x: Number(clampedX.toFixed(2)),
    z: Number(clampedZ.toFixed(2)),
  };
}
