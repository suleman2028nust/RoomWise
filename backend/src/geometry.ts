/**
 * Geometry utilities for 2D oriented-rectangle collision detection.
 *
 * Room coordinate system (matches the architecture document):
 *   Origin  → south-west floor corner
 *   +x      → along room width
 *   +z      → along room length
 *   +y      → up (ceiling direction) – not used here
 *
 * All inputs are in metres.
 */

// ─── 2-D vector helpers ───────────────────────────────────────────────────────

type V2 = { x: number; y: number };

function sub(a: V2, b: V2): V2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function dot(a: V2, b: V2): number {
  return a.x * b.x + a.y * b.y;
}

function perp(v: V2): V2 {
  return { x: -v.y, y: v.x };
}

// ─── Oriented-rectangle type ──────────────────────────────────────────────────

interface ORect {
  cx: number;   // centre x
  cz: number;   // centre z
  hw: number;   // half-width  (along local x after rotation)
  hd: number;   // half-depth  (along local z after rotation)
  angle: number; // rotationY in radians
}

/** Four corners of an oriented rectangle, returned in xz-as-xy 2-D space. */
function corners(r: ORect): V2[] {
  const cos = Math.cos(r.angle);
  const sin = Math.sin(r.angle);
  // Local axes
  const ax: V2 = { x: cos, y: sin };
  const az: V2 = { x: -sin, y: cos };
  const c: V2 = { x: r.cx, y: r.cz };

  return [
    { x: c.x + ax.x * r.hw + az.x * r.hd, y: c.y + ax.y * r.hw + az.y * r.hd },
    { x: c.x - ax.x * r.hw + az.x * r.hd, y: c.y - ax.y * r.hw + az.y * r.hd },
    { x: c.x - ax.x * r.hw - az.x * r.hd, y: c.y - ax.y * r.hw - az.y * r.hd },
    { x: c.x + ax.x * r.hw - az.x * r.hd, y: c.y + ax.y * r.hw - az.y * r.hd },
  ];
}

/** Project a set of points onto a separating axis and return [min, max]. */
function project(pts: V2[], axis: V2): [number, number] {
  let min = Infinity, max = -Infinity;
  for (const p of pts) {
    const v = dot(p, axis);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/** Returns true when two intervals overlap (strict). */
function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[1] > b[0] && b[1] > a[0];
}

/**
 * Separating Axis Theorem test for two oriented rectangles in 2-D (xz plane).
 * Returns true when the rectangles overlap (i.e. they collide).
 */
export function satOverlap(a: ORect, b: ORect): boolean {
  const ca = corners(a);
  const cb = corners(b);

  // Candidate axes: normals of each rectangle's edges
  const axes: V2[] = [];
  for (let i = 0; i < ca.length; i++) {
    const edge = sub(ca[(i + 1) % ca.length]!, ca[i]!);
    axes.push(perp(edge));
  }
  for (let i = 0; i < cb.length; i++) {
    const edge = sub(cb[(i + 1) % cb.length]!, cb[i]!);
    axes.push(perp(edge));
  }

  for (const axis of axes) {
    const pa = project(ca, axis);
    const pb = project(cb, axis);
    if (!overlaps(pa, pb)) return false; // separating axis found
  }
  return true; // no separating axis → overlap
}

// ─── Public validator ─────────────────────────────────────────────────────────

export interface OpeningDef {
  type: 'door' | 'window' | 'archway';
  wall: 'north' | 'south' | 'east' | 'west';
  offsetFromCorner: number;
  width: number;
}

export interface FurniturePlacement {
  supportId?: string;
  elevation?: number;
  id: string;
  catalogItemId: string;
  name?: string;
  category?: string;
  position: { x: number; z: number };
  rotationY: number;
  dimensions: { width: number; depth: number; height?: number };
}

export interface GeometryIssue {
  type: 'out-of-bounds' | 'overlap' | 'door-blocked' | 'window-blocked' | 'clearance';
  ids: string[];
  description: string;
}

export interface GeometryReport {
  issues: GeometryIssue[];
}

export function toORect(p: FurniturePlacement): ORect {
  return {
    cx: p.position.x,
    cz: p.position.z,
    hw: p.dimensions.width / 2,
    hd: p.dimensions.depth / 2,
    angle: p.rotationY,
  };
}

export function isFloorCovering(catalogItemId: string, category?: string): boolean {
  const id = catalogItemId.toLowerCase();
  const cat = (category ?? '').toLowerCase();
  return id.includes('rug') || id.includes('mat') || cat === 'decor' && id.includes('carpet');
}

/**
 * Check all placements against:
 *  1. Room boundary (footprint corners must fit inside [0,W]×[0,L])
 *  2. Pairwise furniture overlap (SAT, ignoring rugs which sit flat under furniture)
 *  3. Door swing & ingress clearance zones (0.9 m buffer)
 *  4. Window obstruction by tall furniture (> 1.5 m)
 */
export function validateGeometry(
  placements: FurniturePlacement[],
  room: { width: number; length: number; openings?: OpeningDef[] },
): GeometryReport {
  const issues: GeometryIssue[] = [];

  // 1. Boundary check: compute axis-aligned bounding box of each rotated rect
  for (const p of placements) {
    const rect = toORect(p);
    const pts = corners(rect);
    const xs = pts.map((v) => v.x);
    const zs = pts.map((v) => v.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);

    if (minX < -0.05 || maxX > room.width + 0.05 || minZ < -0.05 || maxZ > room.length + 0.05) {
      issues.push({
        type: 'out-of-bounds',
        ids: [p.id],
        description:
          `"${p.name || p.catalogItemId}" footprint extends outside the room boundary ` +
          `[x: ${minX.toFixed(2)}–${maxX.toFixed(2)}, z: ${minZ.toFixed(2)}–${maxZ.toFixed(2)}] ` +
          `vs room limits [0–${room.width}m, 0–${room.length}m].`,
      });
    }
  }

  // 2. Pairwise SAT overlap (excluding rugs/flat floor decor)
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i]!;
      const b = placements[j]!;

      // Rugs are flat floor coverings; physical furniture naturally sits on them
      if (isFloorCovering(a.catalogItemId, a.category) || isFloorCovering(b.catalogItemId, b.category)) {
        continue;
      }

      if ((a.supportId === b.id && (a.elevation ?? 0) >= (b.dimensions.height ?? Infinity)) || (b.supportId === a.id && (b.elevation ?? 0) >= (a.dimensions.height ?? Infinity))) continue;
      if (satOverlap(toORect(a), toORect(b))) {
        issues.push({
          type: 'overlap',
          ids: [a.id, b.id],
          description: `"${a.name || a.catalogItemId}" collides with "${b.name || b.catalogItemId}".`,
        });
      }
    }
  }

  // 3. Door & Window access clearance
  const openings = room.openings ?? [];
  for (const op of openings) {
    let clearanceRect: ORect | null = null;
    const doorBuffer = 0.9; // 0.9m door clearance

    if (op.type === 'door') {
      if (op.wall === 'south') {
        clearanceRect = {
          cx: op.offsetFromCorner + op.width / 2,
          cz: doorBuffer / 2,
          hw: op.width / 2,
          hd: doorBuffer / 2,
          angle: 0,
        };
      } else if (op.wall === 'north') {
        clearanceRect = {
          cx: op.offsetFromCorner + op.width / 2,
          cz: room.length - doorBuffer / 2,
          hw: op.width / 2,
          hd: doorBuffer / 2,
          angle: 0,
        };
      } else if (op.wall === 'west') {
        clearanceRect = {
          cx: doorBuffer / 2,
          cz: op.offsetFromCorner + op.width / 2,
          hw: doorBuffer / 2,
          hd: op.width / 2,
          angle: 0,
        };
      } else if (op.wall === 'east') {
        clearanceRect = {
          cx: room.width - doorBuffer / 2,
          cz: op.offsetFromCorner + op.width / 2,
          hw: doorBuffer / 2,
          hd: op.width / 2,
          angle: 0,
        };
      }

      if (clearanceRect) {
        for (const p of placements) {
          if (isFloorCovering(p.catalogItemId, p.category)) continue;
          if (satOverlap(clearanceRect, toORect(p))) {
            issues.push({
              type: 'door-blocked',
              ids: [p.id],
              description: `Door on ${op.wall} wall is obstructed by "${p.name || p.catalogItemId}". 0.9m swing clearance required.`,
            });
          }
        }
      }
    } else if (op.type === 'window') {
      // Check if tall furniture (height >= 1.5m) blocks the window
      const windowZoneBuffer = 0.4;
      let windowRect: ORect | null = null;
      if (op.wall === 'north') {
        windowRect = {
          cx: op.offsetFromCorner + op.width / 2,
          cz: room.length - windowZoneBuffer / 2,
          hw: op.width / 2,
          hd: windowZoneBuffer / 2,
          angle: 0,
        };
      } else if (op.wall === 'south') {
        windowRect = {
          cx: op.offsetFromCorner + op.width / 2,
          cz: windowZoneBuffer / 2,
          hw: op.width / 2,
          hd: windowZoneBuffer / 2,
          angle: 0,
        };
      } else if (op.wall === 'west') {
        windowRect = {
          cx: windowZoneBuffer / 2,
          cz: op.offsetFromCorner + op.width / 2,
          hw: windowZoneBuffer / 2,
          hd: op.width / 2,
          angle: 0,
        };
      } else if (op.wall === 'east') {
        windowRect = {
          cx: room.width - windowZoneBuffer / 2,
          cz: op.offsetFromCorner + op.width / 2,
          hw: windowZoneBuffer / 2,
          hd: op.width / 2,
          angle: 0,
        };
      }

      if (windowRect) {
        for (const p of placements) {
          if (p.catalogItemId.includes('curtain')) continue;
          const height = p.dimensions.height ?? 0;
          if (height >= 1.5 && satOverlap(windowRect, toORect(p))) {
            issues.push({
              type: 'window-blocked',
              ids: [p.id],
              description: `Tall furniture "${p.name || p.catalogItemId}" (height ${height}m) blocks window on the ${op.wall} wall.`,
            });
          }
        }
      }
    }
  }

  return { issues };
}
