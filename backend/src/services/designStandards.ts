/**
 * Architectural Interior Design Standards & Context-Aware Prompt Engineering.
 *
 * Encodes real-world spatial planning rules (walkway clearances, TV viewing
 * distances, dining chair pull-out zones, bedside access, focal-point anchoring)
 * plus strict context-aware editing instructions so the AI preserves existing
 * user furniture and executes only what the user requests.
 */

import type { GenerateDesignRequest, SuggestDesignRequest, CatalogueItem } from '../schemas.js';

export function resolveEffectiveMode(req: GenerateDesignRequest): 'enhance' | 'replace' {
  if (req.designMode === 'enhance') return 'enhance';
  if (req.designMode === 'replace') return 'replace';
  // 'auto': if room already has furniture, preserve & enhance unless brief explicitly asks to start over
  if (req.currentFurniture.length > 0) {
    const b = req.preferences.brief.toLowerCase();
    const wantsFullReset =
      b.includes('replace all') ||
      b.includes('start over') ||
      b.includes('from scratch') ||
      b.includes('redesign everything') ||
      b.includes('clear the room');
    return wantsFullReset ? 'replace' : 'enhance';
  }
  return 'replace';
}

export function describeOpeningZone(
  o: { type: string; wall: string; offsetFromCorner: number; width: number },
  roomWidth: number,
  roomLength: number,
): string {
  const buf = o.type === 'door' ? 0.95 : o.type === 'window' ? 0.45 : 0.6;
  const start = o.offsetFromCorner.toFixed(2);
  const end = (o.offsetFromCorner + o.width).toFixed(2);

  if (o.wall === 'south') {
    return `${o.type} on SOUTH wall (z=0): x=[${start}m..${end}m], keep z=[0..${buf}m] clear`;
  }
  if (o.wall === 'north') {
    return `${o.type} on NORTH wall (z=${roomLength}m): x=[${start}m..${end}m], keep z=[${(roomLength - buf).toFixed(2)}..${roomLength}m] clear`;
  }
  if (o.wall === 'west') {
    return `${o.type} on WEST wall (x=0): z=[${start}m..${end}m], keep x=[0..${buf}m] clear`;
  }
  return `${o.type} on EAST wall (x=${roomWidth}m): z=[${start}m..${end}m], keep x=[${(roomWidth - buf).toFixed(2)}..${roomWidth}m] clear`;
}

export function formatRotationLabel(rad: number): string {
  const norm = ((rad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const deg = Math.round((norm * 180) / Math.PI);
  if (deg < 23 || deg >= 338) return '0 rad (back to South z=0, facing North +z)';
  if (deg >= 68 && deg < 113) return '1.5708 rad (back to East x=W, facing West -x)';
  if (deg >= 158 && deg < 203) return '3.1416 rad (back to North z=L, facing South -z)';
  if (deg >= 248 && deg < 293) return '-1.5708 rad (back to West x=0, facing East +x)';
  return `${rad.toFixed(3)} rad (${deg}°)`;
}

interface Span {
  start: number;
  end: number;
}

/**
 * Subtract opening spans (with small margin) from [0, wallLength] to give the AI
 * exact unobstructed wall segments where furniture can be anchored.
 */
function subtractSpans(wallLength: number, blocked: Span[]): Span[] {
  const sorted = [...blocked]
    .map((b) => ({ start: Math.max(0, b.start), end: Math.min(wallLength, b.end) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const free: Span[] = [];
  let cursor = 0;
  for (const b of sorted) {
    if (b.start - cursor >= 0.35) {
      free.push({ start: Number(cursor.toFixed(2)), end: Number(b.start.toFixed(2)) });
    }
    cursor = Math.max(cursor, b.end);
  }
  if (wallLength - cursor >= 0.35) {
    free.push({ start: Number(cursor.toFixed(2)), end: Number(wallLength.toFixed(2)) });
  }
  return free;
}

function buildWallSpatialSummary(room: GenerateDesignRequest['room']): string {
  const walls: Array<{
    name: 'north' | 'south' | 'west' | 'east';
    len: number;
    axis: 'x' | 'z';
    rot: string;
    edgeDesc: string;
  }> = [
    { name: 'north', len: room.width, axis: 'x', rot: '3.1416', edgeDesc: `z=${room.length.toFixed(2)} - depth/2 - 0.05` },
    { name: 'south', len: room.width, axis: 'x', rot: '0', edgeDesc: `z=depth/2 + 0.05` },
    { name: 'west', len: room.length, axis: 'z', rot: '-1.5708', edgeDesc: `x=depth/2 + 0.05` },
    { name: 'east', len: room.length, axis: 'z', rot: '1.5708', edgeDesc: `x=${room.width.toFixed(2)} - depth/2 - 0.05` },
  ];

  return walls
    .map((w) => {
      const ops = room.openings.filter((o) => o.wall === w.name);
      const blocked: Span[] = ops.map((o) => ({
        start: o.offsetFromCorner - (o.type === 'door' ? 0.2 : 0.05),
        end: o.offsetFromCorner + o.width + (o.type === 'door' ? 0.2 : 0.05),
      }));
      const free = subtractSpans(w.len, blocked);
      const freeStr =
        free.length === 0
          ? 'NO large solid span (avoid placing wide/tall anchor here)'
          : free.map((s) => `${w.axis}=[${s.start}..${s.end}m] (${(s.end - s.start).toFixed(2)}m)`).join(', ');
      const obsStr =
        ops.length === 0
          ? 'solid wall'
          : ops.map((o) => `${o.type} at ${w.axis}=[${o.offsetFromCorner.toFixed(2)}..${(o.offsetFromCorner + o.width).toFixed(2)}m]`).join('; ');
      return `  - ${w.name.toUpperCase()} (${w.len.toFixed(2)}m, ${obsStr}): FREE spans: ${freeStr} | flush anchor: rotationY=${w.rot}, ${w.edgeDesc}`;
    })
    .join('\n');
}

function buildRoomScaleGuidance(room: GenerateDesignRequest['room']): string {
  const area = room.width * room.length;
  const minDim = Math.min(room.width, room.length);
  const maxDim = Math.max(room.width, room.length);
  const tier = area < 13 || minDim < 3.4 ? 'COMPACT' : area <= 22 ? 'MEDIUM' : 'SPACIOUS';
  const maxRugW = Math.max(1.2, Number((room.width - 0.6).toFixed(2)));
  const maxRugL = Math.max(1.2, Number((room.length - 0.6).toFixed(2)));

  const notes: string[] = [
    `ROOM SCALE: ${tier} (${room.width.toFixed(2)}m × ${room.length.toFixed(2)}m = ${area.toFixed(1)} m², min span ${minDim.toFixed(2)}m, max span ${maxDim.toFixed(2)}m).`,
    `  - RUG SIZING: Any rug (rug-rect-01 / rug-living-01, isResizable=true) MUST have dimensions fitting comfortably inside the room: width <= ${maxRugW}m and depth <= ${maxRugL}m (orient rug along the longer axis if needed).`,
  ];

  if (tier === 'COMPACT') {
    notes.push(
      `  - COMPACT ROOM RULES: Room is tight — choose appropriately scaled pieces (e.g. Queen Bed instead of King Bed; 3-Seater Sofa instead of L-Shape Sectional; 4-Seater Dining Table instead of 6-Seater). Keep 4–6 essential pieces so >= 0.75m walkways remain clear!`,
    );
  } else if (tier === 'MEDIUM') {
    notes.push(
      `  - MEDIUM ROOM RULES: Balance 5–8 pieces proportionally to the ${room.width.toFixed(2)}m × ${room.length.toFixed(2)}m footprint. Ensure >= 0.80m walkways around main anchors.`,
    );
  } else {
    notes.push(
      `  - SPACIOUS ROOM RULES: Room is generous (${area.toFixed(1)} m²) — use full-scale anchors (King Bed / L-Shape Sectional / 6-Seater Dining Table where appropriate) and fill zones naturally without leaving huge empty voids or crowding everything into one corner.`,
    );
  }

  return notes.join('\n');
}

export function getRoomTypeBlueprint(roomType: string): string {
  const rt = roomType.toLowerCase();
  if (rt.includes('living') || rt.includes('lounge') || rt.includes('family')) {
    return `LIVING ROOM ARCHITECTURAL STANDARDS:
  - Essential core pieces: 3-Seater or L-Shape Sofa (anchor), Coffee Table, Media & TV Console, Area Rug, Accent Armchair/Ottoman, Side Table, Lighting (Arc or Floor Lamp), Plant.
  - Focal-point rule: Sofa MUST face the Media & TV Console across the room (ideal viewing distance 2.0m–3.5m).
  - Coffee table sits parallel to and 0.40m–0.50m in front of the sofa seat edge.
  - Area rug sits under the front legs of the sofa and under the coffee table.
  - Maintain >= 0.85m main walkway from the entry door into the seating zone.`;
  }
  if (rt.includes('dining')) {
    return `DINING ROOM ARCHITECTURAL STANDARDS:
  - Essential core pieces: Dining Table (6-seater for rooms >= 4.8m, 4-seater for smaller rooms), 4–6 Dining Chairs, Dining Sideboard Buffet against a solid wall, Area Rug under table, Lighting/Plant.
  - Clearance rule: Leave >= 0.90m between table edge and walls/sideboard so chairs can pull out comfortably.
  - Chair orientation: Every dining chair MUST face INWARD toward the dining table center (table on North side -> chair rotationY=3.1416; South side -> 0; West side -> -1.5708; East side -> 1.5708).
  - Sideboard buffet sits flush against a non-door wall with its front facing the dining table.`;
  }
  if (rt.includes('office') || rt.includes('study') || rt.includes('work')) {
    return `HOME OFFICE / STUDY ARCHITECTURAL STANDARDS:
  - Essential core pieces: Writing Desk, Desk Chair, Tall Bookshelf, Floor/Table Lamp, Reading Armchair (if space allows), Area Rug, Plant.
  - Lighting & glare: Position desk near a window (perpendicular to window is ideal) or facing into the room, never blocking a door.
  - Chair placement: Desk Chair sits on the FRONT (+z local) side of the desk, ~0.15m–0.25m gap, facing DIRECTLY INTO the desk (chair rotationY = desk rotationY + π), with >= 0.85m push-back space behind the chair.
  - Bookshelf sits flush against a solid wall (never blocking windows).`;
  }
  return `BEDROOM ARCHITECTURAL STANDARDS:
  - Essential core pieces: Queen or King Bed (anchor), 2 Bedside Nightstands, Wardrobe (against solid non-window wall), Dresser with Mirror, Floor/Table Lamp, Area Rug, End-of-Bed Bench (if length >= 5.0m), Plant.
  - Bed placement: Headboard MUST sit flush against a solid wall (preferring walls without doors or windows). Leave >= 0.60m walking clearance on both left and right sides of the bed.
  - Nightstands flank the bed symmetrically with the SAME rotationY as the bed, flush against the headboard wall.
  - Wardrobe (height 2.1m) MUST NOT block windows or doors.`;
}

export function buildDesignSystemInstruction(): string {
  return `You are a senior architectural interior designer for RoomWise.
You design rooms strictly following architectural ergonomics, real-world proportions, and exact user instructions.

COORDINATE SYSTEM (metres):
- Origin (0, 0) = South-West floor corner.
- x-axis = East (0 to roomWidth). West wall: x=0 | East wall: x=roomWidth.
- z-axis = North (0 to roomLength). South wall: z=0 | North wall: z=roomLength.
- position = footprint CENTRE { "x": number, "z": number }.

EXACT FURNITURE ORIENTATION CONVENTION (CRITICAL):
- Every item in the catalogue has its BACK at local -z (headboard, sofa/chair backrest, wardrobe/TV/desk back) and FRONT at local +z (seat front, TV screen, drawer fronts, sitting side).
- Use these EXACT rotationY values (radians):
  * 0        -> BACK against SOUTH wall (z=0),         FRONT faces NORTH (+z)
  * 3.1416   -> BACK against NORTH wall (z=roomLength),FRONT faces SOUTH (-z)
  * -1.5708  -> BACK against WEST wall  (x=0),         FRONT faces EAST  (+x)
  * 1.5708   -> BACK against EAST wall  (x=roomWidth), FRONT faces WEST  (-x)
- ROTATED FOOTPRINT MATH:
  * At rotationY = 0 or 3.1416: item spans 'width' along x and 'depth' along z.
    Flush on North wall: z = roomLength - depth/2 - 0.05, rotationY = 3.1416.
    Flush on South wall: z = depth/2 + 0.05, rotationY = 0.
  * At rotationY = ±1.5708: item spans 'depth' along x and 'width' along z!
    Flush on West wall: x = depth/2 + 0.05, rotationY = -1.5708.
    Flush on East wall: x = roomWidth - depth/2 - 0.05, rotationY = 1.5708.

COLOR & MATERIAL STANDARDS — 60-30-10 Principle (MANDATORY):
Output "roomColors" + authentic "color" hex on EVERY furniture piece:
- 60% DOMINANT (Walls & Ceiling):
  • Standard/Airy: Soft neutral/cream/greige (#F2ECE1, #EAE3D5). Optional 1 accent wall (behind bed/sofa) in a muted deeper tone.
  • Dark/Moody Luxury (only if requested): Desaturated architectural darks (#2C3033 charcoal, #1E2A38 navy, #1B3B38 deep teal, #233B2E forest). Ceiling stays light (#F8F5EE).
- 30% SECONDARY (Furniture & Textiles):
  • Upholstered pieces (bed, sofa, chairs, bench): Secondary textile color (cream bouclé #EAE3D5, cognac #9E5B34, olive #6B7558, or jewel tone if walls are light).
  • Wood casegoods (wardrobe, dresser, nightstand, desk, tables, bookshelf, TV console): NATURAL WOOD TONES (MCM/Luxury: Walnut #5C3D2E, Teak #8B5A2B, Honey Oak #A67B5B; Scandi/Minimalist: Light Oak #C8AD8D) — NOT painted the same flat color as walls!
- 10% ACCENT (Lamps, planters, small decor): Boldest/metallic swatch (brass/gold #C59B27, terracotta #B5744C). NEVER paint an entire wall or wardrobe in 10% metallic/pop gold unless explicitly requested.
- FLOORING (CRITICAL): Always realistic architectural flooring — NEVER saturated wall/accent colors (no teal/blue/green/red floors!). Light/Scandi: Light Oak/Limestone (#D8C9B4). MCM/Organic: Honey Oak/Teak/Walnut (#A67B5B, #7D5636). Dark Luxury: Rich Walnut (#5B3E2B) or High-Contrast Limestone (#D8CFC2).
- AREA RUGS: Soft neutral woven tones (#E6DEC8, #D5CAB8) — NOT loud bright yellow/gold squares.
- CONTRAST: Never assign the same hex to walls and large furniture. Dark walls → light upholstery + warm wood casegoods + warm wood/limestone floor + brass accents.
- USER OVERRIDE: Honor explicit user color/wall requests literally; keep wood & textiles temperature-harmonious.

STRICT RULES:
1. Only use catalogItemId values from the AVAILABLE CATALOGUE. Never invent IDs.
2. Keep all furniture footprints strictly inside [0, roomWidth] × [0, roomLength].
3. Zero collisions between non-rug furniture (only rugs sit flat under furniture).
4. Respect ALL door clearance zones (>= 0.95m clear) and keep tall items (height >= 1.5m) away from windows.
5. CONTEXT-AWARE RULE (VERY IMPORTANT):
   - In ENHANCE MODE: The user ALREADY placed furniture in the room. You MUST PRESERVE every existing item (same catalogItemId, position, rotationY, color) UNLESS the user's brief explicitly asks to move, rotate, remove, or replace that specific item. Only add/place what the user specifically asked for, fitting around the existing items without colliding!
   - In REPLACE MODE: Design a complete, cohesive room layout from scratch.
   - Always follow the user's explicit brief literally — if they ask for specific items or walls, do exactly what they asked.

OUTPUT FORMAT: Respond ONLY with valid JSON:
{
  "styleName": "string",
  "summary": "string (1-2 sentences explaining what was designed or added)",
  "palette": [{ "name": "string", "hex": "#RRGGBB" }],
  "roomColors": {
    "walls": {
      "north": "#RRGGBB",
      "south": "#RRGGBB",
      "east":  "#RRGGBB",
      "west":  "#RRGGBB"
    },
    "floor":   "#RRGGBB",
    "ceiling": "#F8F5EE"
  },
  "furniture": [
    {
      "catalogItemId": "string",
      "name": "string",
      "category": "string",
      "position": { "x": number, "z": number },
      "rotationY": number,
      "dimensions": { "width": number, "depth": number, "height": number },
      "color": "#RRGGBB",
      "isResizable": false
    }
  ],
  "designNotes": ["string"]
}
NOTE on roomColors: All 4 wall keys must be present. By default north/south/east/west may share the same lightest-swatch hex; only the accent wall (if any) differs. Floor must be a darker hex than walls.`;
}

export function buildDesignUserPrompt(req: GenerateDesignRequest): string {
  const { room, preferences, catalogue, currentFurniture, images } = req;
  const effectiveMode = resolveEffectiveMode(req);

  const catalogueText = catalogue
    .map(
      (item: CatalogueItem) =>
        `  - "${item.id}": ${item.name} (${item.category}) ${item.dimensions.width}×${item.dimensions.depth}×${item.dimensions.height}m` +
        (item.price !== undefined ? ` $${item.price}` : ''),
    )
    .join('\n');

  const openingsText =
    room.openings.length === 0
      ? '  None (all 4 walls are solid).'
      : room.openings.map((o) => `  - ${describeOpeningZone(o, room.width, room.length)}`).join('\n');

  const walls = ['north', 'south', 'west', 'east'] as const;
  const solidWalls = walls.filter((w) => !room.openings.some((o) => o.wall === w));
  const doorWalls = walls.filter((w) => room.openings.some((o) => o.wall === w && o.type === 'door'));

  const existingText =
    currentFurniture.length === 0
      ? '  Empty room (no furniture placed yet).'
      : currentFurniture
          .map(
            (f) =>
              `  - "${f.name}" (catalogItemId="${f.catalogItemId}", cat=${f.category}) at (x=${f.position.x.toFixed(2)}m, z=${f.position.z.toFixed(2)}m), ` +
              `size=${f.dimensions.width}×${f.dimensions.depth}×${f.dimensions.height}m, rot=${formatRotationLabel(f.rotationY)}` +
              (f.color ? `, color=${f.color}` : ''),
          )
          .join('\n');

  const modeInstruction =
    effectiveMode === 'enhance'
      ? `MODE: ENHANCE (CONTEXT-AWARE EDIT)
  The user already has ${currentFurniture.length} item(s) in the room (listed below).
  YOU MUST include those existing items in your output furniture array at their exact positions/rotations/colors (unless the user explicitly asks to move/replace/remove one), and ONLY add or adjust what the user's brief asks for. Do NOT randomly delete or rearrange their existing furniture!`
      : `MODE: REPLACE (FRESH FULL DESIGN)
  Design a complete, cohesive ${preferences.roomType} layout from scratch.`;

  const imageContext =
    images.length > 0
      ? `\nREFERENCE IMAGES ATTACHED (${images.length}): Inspect the attached image(s) for color palette, furniture style, materials, and room layout cues.`
      : '';

  // Surface colors already applied to the room (so AI knows current state)
  const wallColorText = (() => {
    const wc = (room as Record<string, unknown>).wallColors as Record<string, string> | undefined;
    const wSingle = (room as Record<string, unknown>).wallColor as string | undefined;
    if (wc && Object.keys(wc).length > 0) {
      return Object.entries(wc).map(([w, h]) => `    ${w}: ${h}`).join('\n');
    }
    return `    all walls: ${wSingle || 'default (not set)'}`;
  })();
  const floorColorText = ((room as Record<string, unknown>).floorColor as string | undefined) || 'default (not set)';

  return `ROOM BOUNDARY & SPATIAL BUDGET:
  Width (x-axis): ${room.width}m (0 .. ${room.width})
  Length (z-axis): ${room.length}m (0 .. ${room.length})
  Height: ${room.height}m
  Solid unobstructed walls: ${solidWalls.length > 0 ? solidWalls.join(', ') : 'none'}
  Walls with doors (keep >= 0.95m clear): ${doorWalls.length > 0 ? doorWalls.join(', ') : 'none'}

WALL-BY-WALL USABLE SPANS & ANCHOR MATH:
${buildWallSpatialSummary(room)}

Openings & Clearance Zones:
${openingsText}

${buildRoomScaleGuidance(room)}

${getRoomTypeBlueprint(preferences.roomType)}

${modeInstruction}

CURRENT FURNITURE IN ROOM:
${existingText}

USER REQUEST:
  Room type: ${preferences.roomType}
  Style: ${preferences.style}
  Brief: ${preferences.brief}
  ${preferences.budget !== undefined ? `Budget: ${preferences.budget} ${preferences.currency ?? 'USD'}` : ''}
  ${preferences.maxFurnitureItems !== undefined ? `Max total furniture items: ${preferences.maxFurnitureItems}` : ''}${imageContext}

CURRENT ROOM SURFACE COLORS (apply 60-30-10 on top of or in complement to these):
  Walls:
${wallColorText}
  Floor: ${floorColorText}
  (If the user brief specifies new colors, override the above. Otherwise, evolve from them.)

AVAILABLE CATALOGUE (use ONLY these IDs):
${catalogueText}`;
}

export function buildSuggestPrompts(
  req: SuggestDesignRequest,
  geometryIssues: string[],
): { systemPrompt: string; userPrompt: string } {
  const furnitureSummary =
    req.currentFurniture.length === 0
      ? 'No furniture currently placed.'
      : req.currentFurniture
          .map(
            (f) =>
              `  - ${f.name} (id=${f.catalogItemId}, cat=${f.category}) at (x=${f.position.x.toFixed(2)}m, z=${f.position.z.toFixed(2)}m), size=${f.dimensions.width}×${f.dimensions.depth}×${f.dimensions.height}m, rot=${formatRotationLabel(f.rotationY)}`,
          )
          .join('\n');

  const openingsText =
    req.room.openings.length === 0
      ? 'None.'
      : req.room.openings.map((o) => `  - ${describeOpeningZone(o, req.room.width, req.room.length)}`).join('\n');

  const catalogueBrief = req.catalogue
    .map((c) => `${c.id}: ${c.name} (${c.category}, ${c.dimensions.width}×${c.dimensions.depth}m)`)
    .join('; ');

  const systemPrompt = `You are a senior interior architect reviewing a user's current room layout in RoomWise.
Coordinate system: (0,0) is SW corner, +x is East (0..${req.room.width}m), +z is North (0..${req.room.length}m).

${getRoomTypeBlueprint(req.preferences.roomType)}

Give practical, specific, spatially accurate advice referencing the user's actual furniture, walls (North/South/East/West), doors, windows, and clearances.

Respond ONLY with valid JSON matching:
{
  "overallScore": number (1 to 10, one decimal),
  "headline": "string (1 short sentence summarizing the layout)",
  "strengths": ["string"],
  "suggestions": [
    {
      "category": "layout" | "orientation" | "lighting" | "circulation" | "color" | "furniture",
      "priority": "high" | "medium" | "low",
      "title": "string",
      "detail": "string (specific advice referencing walls/coordinates/openings)"
    }
  ],
  "recommendedAdditions": [
    {
      "catalogItemId": "string (must exist in catalogue)",
      "name": "string",
      "reason": "string"
    }
  ]
}`;

  const userPrompt = `ROOM: ${req.room.width}m (W) × ${req.room.length}m (L) × ${req.room.height}m (H)
ROOM TYPE: ${req.preferences.roomType} | STYLE: ${req.preferences.style}
${req.preferences.brief ? `USER BRIEF: ${req.preferences.brief}` : ''}
OPENINGS:
${openingsText}

CURRENT PLACED FURNITURE (${req.currentFurniture.length} items):
${furnitureSummary}

DETECTED GEOMETRY ISSUES:
${geometryIssues.length > 0 ? geometryIssues.map((i) => `  - ${i}`).join('\n') : 'None — all items fit cleanly.'}

USER QUESTION / REQUEST:
${req.question?.trim() ? req.question.trim() : 'Review my room layout against interior design standards and give actionable suggestions for orientation, flow, lighting, and missing essentials.'}

CATALOGUE ITEMS AVAILABLE TO RECOMMEND:
${catalogueBrief}`;

  return { systemPrompt, userPrompt };
}
