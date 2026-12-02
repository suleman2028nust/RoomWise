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

export function getThemeGuidance(style: string): string {
  const s = style.toLowerCase();
  if (s.includes('dark') || s.includes('luxury')) {
    return `THEME (${style}): Deep midnight charcoal/iron walls (#1F2421) with wainscoting; ebonized dark walnut herringbone floor (#3B2D26); warm taupe/cream bouclé upholstery (#5C534D / #EAE3D5) for contrast; aged brass/gold 10% accents (#D4AF37) on lamps, mirror, bar cart; warm 2700K layered lighting.`;
  }
  if (s.includes('mid-century') || s.includes('mcm')) {
    return `THEME (${style}): Warm alabaster walls (#F1ECE2) with optional wood-slat accent wall; rich walnut hardwood floor (#6B4A33); putty/tweed upholstery (#E6DDCD), warm teak wood (#A0643A), retro petrol teal (#2F6F73) & mustard (#D4A23A) 10% accents.`;
  }
  if (s.includes('scandi')) {
    return `THEME (${style}): Soft plaster white walls (#F4F1EA), light ash/birch hardwood floor (#E3D3C2), oatmeal/flax linen upholstery (#DFCAA8), muted sage (#9AA08C) & matte black (#33322F) accents.`;
  }
  if (s.includes('japandi')) {
    return `THEME (${style}): Warm oat walls (#E7DFD2) with wood slats, blonde/smoked oak hardwood floor (#C4A882), greige stone (#CFC5B4) & muted walnut (#5D4E37) furniture, muted clay (#B98C6E) & sumi charcoal (#33322F) accents.`;
  }
  if (s.includes('industrial')) {
    return `THEME (${style}): Warm gypsum plaster/exposed-brick walls (#EBE7E0, brick texture), distressed honey-oak/teak floor (#8C6D53), charcoal slate seating (#3A3F44), terracotta (#C28B63) & earthy olive (#4A5D4E) accents.`;
  }
  if (s.includes('bohemian') || s.includes('organic')) {
    return `THEME (${style}): Chalky alabaster walls (#F4F1EA) with botanical texture, blond oak/terrazzo floor (#D2B48C), undyed oatmeal linen (#A39081), saddle leather (#8B4513) & terracotta (#C28B63) accents, abundant greenery.`;
  }
  if (s.includes('contemporary') || s.includes('modern')) {
    return `THEME (${style}): Architectural pale greige walls (#E8DFD6) with wainscoting, warm greige marble/porcelain floor (#B5A493), tailored slate/caramel upholstery (#3A3F44 / #E0A96D), deep slate (#2E4057) accents.`;
  }
  return `THEME (${style}): Soft plaster white walls (#F4F1EA), blonde white oak hardwood floor (#D4B48C), warm greige/taupe textiles (#CFC5B4 / #A79B8E), muted sage/clay 10% accents.`;
}

export function getRoomTypeBlueprint(roomType: string): string {
  const rt = roomType.toLowerCase();
  if (rt.includes('kitchen')) {
    return `KITCHEN ARCHITECTURAL STANDARDS:
  - Core pieces: Kitchen Counter & Sink, Range Oven & Cooktop, Double-Door Refrigerator, Kitchen Island (if width >= 4.2m & length >= 4.0m), 2–3 Counter Bar Stools, Tall Pantry Cabinet, Runner Rug.
  - Work triangle & clearances: Counter, Stove, and Fridge sit flush along walls; leave >= 1.05m work aisle between wall counters and the Kitchen Island!
  - Bar stools sit along the outer/room-facing edge of the island, facing INTO the island.
  - Floor: tile, terrazzo, or hardwood (never carpet).`;
  }
  if (rt.includes('bath')) {
    return `BATHROOM ARCHITECTURAL STANDARDS:
  - Core pieces: Floating Vanity & Sink, Walk-In Glass Shower (or Freestanding Soaking Tub if room >= 3.2m), Modern Toilet, Bath Linen Cabinet, Runner/Bath Rug, Plant.
  - Plumbing & clearances: Vanity, Shower, and Toilet sit flush against walls; leave >= 0.75m clear in front of vanity/toilet and >= 0.38m side clearance around toilet. Never block windows with tall linen cabinets.
  - Floor: marble, tile, or terrazzo.`;
  }
  if (rt.includes('kid')) {
    return `KIDS ROOM ARCHITECTURAL STANDARDS:
  - Core pieces: Kids / Single Bed (flush against solid wall), Bedside Nightstand, Writing Desk + Desk Chair (near window for daylight), Tall Bookshelf, 3-Door Wardrobe (away from windows), Woven Floor Rug (play zone), Lamp.
  - Safety & flow: Keep center floor open for play (>= 1.0m clear) and >= 0.85m chair push-back space at the desk.`;
  }
  if (rt.includes('entry') || rt.includes('foyer')) {
    return `ENTRYWAY / FOYER ARCHITECTURAL STANDARDS:
  - Core pieces: Entryway Console Table (flush against non-door wall), Full-Length Floor Mirror, End-of-Bed Bench (or Ottoman) for seating, Woven Runner Rug aligned with entry path, Sculptural Plinth or Plant, Floor/Table Lamp.
  - Sightline & flow: Keep >= 1.10m clear entry path from the front door; console & mirror create an immediate welcoming focal point.`;
  }
  if (rt.includes('living') || rt.includes('lounge') || rt.includes('family')) {
    return `LIVING ROOM ARCHITECTURAL STANDARDS:
  - Core pieces: 3-Seater or L-Shape Sofa (anchor), Coffee Table (or Marble Coffee Table), Media & TV Console (or Mid-Century Credenza), Large Living Rug, Accent Armchair, Side Table, Arc/Tripod/Floor Lamp, Tall Plant, Bar Cart (if spacious).
  - Pairing & distances: Sofa faces TV Console across 2.0m–3.5m viewing distance; Coffee Table sits 0.40m–0.50m in front of sofa; Side Table + Floor/Arc Lamp flank sofa/armchair; Rug anchors under front legs of sofa + coffee table. Keep >= 0.85m walkway from door.`;
  }
  if (rt.includes('dining')) {
    return `DINING ROOM ARCHITECTURAL STANDARDS:
  - Core pieces: 6-Seater (if >= 4.8m) or 4-Seater Dining Table, 4–6 Dining Chairs, Dining Sideboard Buffet (or Mid-Century Credenza) against solid wall, Area Rug under table, Floor Lamp / Bar Cart / Plant.
  - Clearances: >= 0.90m pull-out space around table; chairs face INWARD toward table center.`;
  }
  if (rt.includes('office') || rt.includes('study') || rt.includes('work')) {
    return `HOME OFFICE / STUDY ARCHITECTURAL STANDARDS:
  - Core pieces: Writing Desk, Desk Chair, Tall Bookshelf, Floor/Table Lamp, Accent Armchair / Chaise Lounge (if space allows), Area Rug, Plant.
  - Lighting & pairing: Desk perpendicular to window (no glare); Desk Chair sits 0.15m–0.25m in front of desk facing INTO desk, with >= 0.85m push-back clearance.`;
  }
  return `BEDROOM ARCHITECTURAL STANDARDS:
  - Core pieces: Queen or King Bed (anchor), 2 Bedside Nightstands, 3-Door Wardrobe (solid non-window wall), Dresser with Mirror, End-of-Bed Bench (if length >= 4.8m), Floor/Table Lamp, Full-Length Mirror, Woven Rug, Plant.
  - Pairing & sightline: Bed headboard flush on solid focal wall (visible from door, not hidden behind door); Nightstands hug bed sides (<= 0.10m gap, same rotationY); Bench centered 0.15m from bed foot; Rug centered under lower 2/3 of bed extending >= 0.60m past sides; >= 0.60m clearance on both bed sides.`;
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

4-PILLAR ARCHITECTURAL, LIGHTING & LUXURY STANDARDS:
1. ADJACENCY & PAIRING: Functional pairs MUST stay together (nightstands <=0.10m from bed sides; coffee table 0.40-0.50m in front of sofa; floor/arc lamp beside sofa/armchair/desk/dark corner; desk chair facing into desk; dining chairs facing table; bar stools along island). Entry sightline from door should hit the main focal anchor, never the side of a tall wardrobe.
2. ERGONOMICS: Door swing >=0.95m clear; main walkways >=0.85m; bed sides >=0.60m; wardrobe/dresser front >=0.80m; kitchen island aisle >=1.05m; no tall items (>=1.5m) blocking windows.
3. 3-LAYER LIGHTING: Pair natural window daylight with task/accent lighting (floor/arc/table lamps) in corners opposite windows or beside reading/sleeping zones.
4. LUXURY & THEME COHESION: Match the selected THEME's materials, wood tones, wallpaper ("wallTexture"), and flooring ("floorMaterial"). Use symmetry, oversized grounding rugs, and warm metallic/botanical 10% accents.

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
    "wallTexture": "solid | slats | wainscoting | geometric | botanical | brick",
    "floor": "#RRGGBB",
    "floorMaterial": "solid | hardwood | herringbone | tile | terrazzo | marble",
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

${getThemeGuidance(preferences.style)}

${modeInstruction}

CURRENT FURNITURE IN ROOM:
${existingText}

USER REQUEST:
  Room type: ${preferences.roomType}
  Style: ${preferences.style}
  Brief: ${preferences.brief}
  ${preferences.maxFurnitureItems !== undefined ? `Target & max furniture items: ${preferences.maxFurnitureItems} (place ${preferences.maxFurnitureItems} collision-free pieces if room space allows, and never exceed ${preferences.maxFurnitureItems})` : ''}${imageContext}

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

  const wallColorText = (() => {
    const wc = (req.room as Record<string, unknown>).wallColors as Record<string, string> | undefined;
    const wSingle = (req.room as Record<string, unknown>).wallColor as string | undefined;
    const tex = ((req.room as Record<string, unknown>).wallTexture as string | undefined) || 'solid';
    const base = wc && Object.keys(wc).length > 0 ? JSON.stringify(wc) : wSingle || 'default';
    return `${base} (texture: ${tex})`;
  })();
  const floorDesc = `${((req.room as Record<string, unknown>).floorColor as string | undefined) || 'default'} (material: ${((req.room as Record<string, unknown>).floorMaterial as string | undefined) || 'solid'})`;

  const systemPrompt = `You are a senior interior architect reviewing a user's current room layout in RoomWise.
Coordinate system: (0,0) is SW corner, +x is East (0..${req.room.width}m), +z is North (0..${req.room.length}m).

${getRoomTypeBlueprint(req.preferences.roomType)}

${getThemeGuidance(req.preferences.style)}

4-PILLAR ARCHITECTURAL AUDIT RUBRIC (address ALL relevant gaps with exact wall/coordinate/item advice):
1. FURNITURE ADJACENCY & PAIRING: Check if functional pairs are properly grouped (nightstands hugging bed, coffee table 0.45m from sofa, lamp beside seating/dark corner, desk chair facing desk, bar stools at island, rug anchoring zone) and entry sightline is inviting.
2. ERGONOMICS & CLEARANCES: Check door swing (>=0.95m), walkways (>=0.85m), bed-side access (>=0.60m), wardrobe/drawer front clearance (>=0.80m), window obstructions, and glare.
3. 3-LAYER LIGHTING: Check natural daylight vs. dark corners; recommend task + warm ambient/accent lamps (floor/arc/table lamps) where light is missing.
4. LUXURY, COLOR & THEME ELEVATION: Critique wall/floor colors, wallTexture, floorMaterial, and 60-30-10 contrast; suggest specific upgrades (e.g. wood slats/wainscoting, herringbone/marble floor, oversized rug, brass mirror/plinth/lamp) matching the ${req.preferences.style} theme.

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
      "detail": "string (specific advice referencing exact walls, distances, coordinates, lighting, or textures)"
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
ROOM TYPE: ${req.preferences.roomType} | THEME: ${req.preferences.style}
${req.preferences.brief ? `USER BRIEF: ${req.preferences.brief}` : ''}
SURFACES: Walls=${wallColorText} | Floor=${floorDesc}
WALL SPANS:
${buildWallSpatialSummary(req.room)}
OPENINGS:
${openingsText}

CURRENT PLACED FURNITURE (${req.currentFurniture.length} items):
${furnitureSummary}

DETECTED GEOMETRY ISSUES:
${geometryIssues.length > 0 ? geometryIssues.map((i) => `  - ${i}`).join('\n') : 'None — all items fit cleanly.'}

USER QUESTION / REQUEST:
${req.question?.trim() ? req.question.trim() : 'Audit my layout for furniture pairing, ergonomics, 3-layer lighting, theme alignment, and luxury elevation.'}

CATALOGUE ITEMS AVAILABLE TO RECOMMEND:
${catalogueBrief}`;

  return { systemPrompt, userPrompt };
}
