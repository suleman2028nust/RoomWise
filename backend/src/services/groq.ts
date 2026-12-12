/**
 * Groq service (groq.com) – ultra-fast inference using LPU.
 *
 * Coordinate & Rotation Convention (matches RoomViewport.tsx):
 *  - Origin (0, 0) = South-West floor corner
 *  - +x = East (0 .. roomWidth), +z = North (0 .. roomLength)
 *  - South wall: z = 0 | North wall: z = roomLength
 *  - West wall:  x = 0 | East wall:  x = roomWidth
 *  - Every furniture piece has its BACK at local -z and FRONT at local +z:
 *      rotationY = 0          -> back against South wall (z=0),         front faces North (+z)
 *      rotationY = 3.1416     -> back against North wall (z=roomLength),front faces South (-z)
 *      rotationY = -1.5708    -> back against West wall  (x=0),         front faces East  (+x)
 *      rotationY = 1.5708     -> back against East wall  (x=roomWidth), front faces West  (-x)
 */

import OpenAI from 'openai';
import { config } from '../config.js';
import type { GenerateDesignRequest, SuggestDesignRequest, CatalogueItem } from '../schemas.js';
import type {
  Design,
  DesignSuggestionItem,
  DesignSuggestionReport,
  FurnitureInstance,
  PaletteSwatch,
  RecommendedAddition,
} from '../types.js';
import { generateFallbackDesign, generateFallbackSuggestions } from './fallback.js';
import { validateGeometry, type OpeningDef } from '../geometry.js';
import {
  buildDesignSystemInstruction,
  buildDesignUserPrompt,
  buildSuggestPrompts,
} from './designStandards.js';
import { v4 as uuidv4 } from 'uuid';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function clampRotatedToRoom(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotationY: number,
  roomWidth: number,
  roomLength: number,
  padding = 0.04,
): { x: number; z: number } {
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  const effHalfW = (width * cos + depth * sin) / 2;
  const effHalfD = (width * sin + depth * cos) / 2;

  const clampedX =
    effHalfW * 2 + padding * 2 >= roomWidth
      ? roomWidth / 2
      : Math.max(effHalfW + padding, Math.min(roomWidth - effHalfW - padding, x));
  const clampedZ =
    effHalfD * 2 + padding * 2 >= roomLength
      ? roomLength / 2
      : Math.max(effHalfD + padding, Math.min(roomLength - effHalfD - padding, z));

  return {
    x: Number(clampedX.toFixed(2)),
    z: Number(clampedZ.toFixed(2)),
  };
}

function describeOpeningZone(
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

function formatRotationLabel(rad: number): string {
  const norm = ((rad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const deg = Math.round((norm * 180) / Math.PI);
  if (deg < 23 || deg >= 338) return '0° (facing North +z, back to South)';
  if (deg >= 68 && deg < 113) return '90° (facing West -x, back to East)';
  if (deg >= 158 && deg < 203) return '180° (facing South -z, back to North)';
  if (deg >= 248 && deg < 293) return '270° (facing East +x, back to West)';
  return `${deg}°`;
}

// ─── Prompt builders ──────────────────────────────────────────────────────────

function buildSystemInstruction(): string {
  return `You are an expert architectural interior designer for the RoomWise application.
Your task is to propose realistic, well-oriented, collision-free furniture layouts and color palettes.

COORDINATE SYSTEM (strictly in metres):
- Origin (0, 0) is the South-West floor corner.
- x-axis = East (0 to roomWidth). West wall is x=0; East wall is x=roomWidth.
- z-axis = North (0 to roomLength). South wall is z=0; North wall is z=roomLength.
- position is the footprint CENTRE in metres: { "x": number, "z": number }.

FURNITURE ORIENTATION CONVENTION (CRITICAL — READ CAREFULLY):
- Every furniture piece in the catalogue has its BACK at local -z (headboard, sofa backrest, chair backrest, wardrobe/TV back) and its FRONT at local +z (seat front, TV screen, drawer fronts).
- Use these EXACT rotationY values (in radians):
  * rotationY = 0        -> BACK against SOUTH wall (z=0),        FRONT faces NORTH (+z)
  * rotationY = 3.1416   -> BACK against NORTH wall (z=roomLength),FRONT faces SOUTH (-z)
  * rotationY = -1.5708  -> BACK against WEST wall  (x=0),        FRONT faces EAST  (+x)
  * rotationY = 1.5708   -> BACK against EAST wall  (x=roomWidth), FRONT faces WEST  (-x)
- IMPORTANT FOR ROTATED DIMENSIONS:
  * At rotationY = 0 or 3.1416: item spans 'width' along x and 'depth' along z.
    Example against North wall (z=roomLength): z = roomLength - depth/2 - 0.06, rotationY = 3.1416.
  * At rotationY = ±1.5708: item spans 'depth' along x and 'width' along z!
    Example against West wall (x=0): x = depth/2 + 0.06, rotationY = -1.5708.
    Example against East wall (x=roomWidth): x = roomWidth - depth/2 - 0.06, rotationY = 1.5708.

INTERIOR DESIGN SPATIAL RULES:
1. Only use catalogue item IDs from the provided catalogue. Never invent IDs.
2. Keep all furniture footprints strictly inside [0, roomWidth] × [0, roomLength].
3. Avoid overlapping furniture (only rugs sit flat under other items).
4. Respect ALL door clearance zones (leave >= 0.95m clear in front of every door).
5. Never place tall items (height >= 1.5m) or bed headboards in front of windows.
6. Orient items naturally:
   - Beds: headboard flush against a solid wall (e.g. if North wall, rotationY=3.1416; if West wall, rotationY=-1.5708). Nightstands flank the bed with the same rotationY.
   - Sofas & TV Consoles: face each other! Coffee table sits ~0.45m in front of the sofa.
   - Desks & Desk Chairs: desk back near wall or facing room; chair sits on the front side of the desk facing INTO the desk (opposite rotationY of desk).
   - Dining Chairs: sit around the dining table facing INWARD toward the table center.
   - Wardrobes, Dressers, Bookshelves, Sideboards: backs flush against a wall, fronts facing INTO the room.
7. Respect maxFurnitureItems as both target and hard limit if provided.

OUTPUT FORMAT: Respond ONLY with valid JSON matching:
{
  "styleName": "string",
  "summary": "string (1-2 sentences)",
  "palette": [{ "name": "string", "hex": "#RRGGBB" }],
  "furniture": [
    {
      "catalogItemId": "string",
      "name": "string",
      "category": "string",
      "position": { "x": number, "z": number },
      "rotationY": number,
      "dimensions": { "width": number, "depth": number, "height": number },
      "color": "#RRGGBB or omit",
      "isResizable": false
    }
  ],
  "designNotes": ["string"]
}`;
}

function buildUserPrompt(req: GenerateDesignRequest): string {
  const { room, preferences, catalogue, images } = req;

  const catalogueText = catalogue
    .map(
      (item: CatalogueItem) =>
        `  - id: "${item.id}" | ${item.name} (${item.category}) | ` +
        `W=${item.dimensions.width}m × D=${item.dimensions.depth}m × H=${item.dimensions.height}m` +
        (item.price !== undefined ? ` | price: ${item.price}` : '') +
        (item.defaultColor ? ` | defaultColor: ${item.defaultColor}` : '') +
        (item.isResizable ? ' | resizable' : ''),
    )
    .join('\n');

  const openingsText =
    room.openings.length === 0
      ? 'None specified (all 4 walls are solid).'
      : room.openings.map((o) => `  - ${describeOpeningZone(o, room.width, room.length)}`).join('\n');

  const walls = ['north', 'south', 'west', 'east'] as const;
  const solidWalls = walls.filter((w) => !room.openings.some((o) => o.wall === w));
  const doorWalls = walls.filter((w) => room.openings.some((o) => o.wall === w && o.type === 'door'));

  const imageContext =
    images.length > 0
      ? `\nUSER REFERENCE IMAGES (${images.length}):\n` +
        images.map((img, idx) => `  - Image ${idx + 1}: ${img.purpose}`).join('\n') +
        '\nReflect this mood and material warmth in your palette and notes.'
      : '';

  return `ROOM DIMENSIONS:
  Width (x-axis): ${room.width}m (0 to ${room.width})
  Length (z-axis): ${room.length}m (0 to ${room.length})
  Ceiling Height: ${room.height}m
  Solid unobstructed walls: ${solidWalls.length > 0 ? solidWalls.join(', ') : 'none'}
  Walls with doors (keep clear): ${doorWalls.length > 0 ? doorWalls.join(', ') : 'none'}
  Openings & Clearance Zones:
${openingsText}

DESIGN PREFERENCES:
  Room type: ${preferences.roomType}
  Style: ${preferences.style}
  Brief: ${preferences.brief}
  ${preferences.maxFurnitureItems !== undefined ? `Max furniture items: ${preferences.maxFurnitureItems}` : ''}
${imageContext}

AVAILABLE CATALOGUE (use ONLY these IDs):
${catalogueText}

Generate a complete, properly oriented, collision-free furniture layout and color palette.`;
}

// ─── Response parser & geometry auto-repair ───────────────────────────────────

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
function safeHex(v: unknown): string | undefined {
  return typeof v === 'string' && HEX_RE.test(v) ? v : undefined;
}

function parseRoomColors(
  raw: RawDesign['roomColors'],
): import('../types.js').RoomColors | undefined {
  if (!raw) return undefined;
  const walls: import('../types.js').RoomColors['walls'] = {};
  if (raw.walls) {
    for (const side of ['north', 'south', 'east', 'west'] as const) {
      const h = safeHex(raw.walls[side]);
      if (h) walls[side] = h;
    }
  }
  const result: import('../types.js').RoomColors = {};
  if (Object.keys(walls).length > 0) result.walls = walls;
  if (typeof raw.wallTexture === 'string' && WALL_TEXTURES.has(raw.wallTexture)) {
    result.wallTexture = raw.wallTexture as import('../types.js').WallTextureType;
  }
  const floor = safeHex(raw.floor);
  if (floor) result.floor = floor;
  if (typeof raw.floorMaterial === 'string' && FLOOR_MATERIALS.has(raw.floorMaterial)) {
    result.floorMaterial = raw.floorMaterial as import('../types.js').FloorMaterialType;
  }
  const ceiling = safeHex(raw.ceiling);
  if (ceiling) result.ceiling = ceiling;
  return Object.keys(result).length > 0 ? result : undefined;
}

interface RawFurnitureItem {
  catalogItemId?: string;
  name?: string;
  category?: string;
  position?: { x?: number; z?: number };
  rotationY?: number;
  dimensions?: { width?: number; depth?: number; height?: number };
  modelPath?: string;
  color?: string;
  price?: number;
  isResizable?: boolean;
}

const WALL_TEXTURES = new Set(['solid', 'slats', 'wainscoting', 'geometric', 'botanical', 'brick']);
const FLOOR_MATERIALS = new Set(['solid', 'hardwood', 'herringbone', 'tile', 'terrazzo', 'marble']);

interface RawDesign {
  styleName?: string;
  summary?: string;
  palette?: Array<{ name?: string; hex?: string }>;
  furniture?: RawFurnitureItem[];
  designNotes?: string[];
  roomColors?: {
    walls?: { north?: string; south?: string; east?: string; west?: string };
    wallTexture?: string;
    floor?: string;
    floorMaterial?: string;
    ceiling?: string;
  };
}

function extractJsonString(raw: string): string {
  let text = raw.trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }
  return text;
}

/**
 * If an AI-placed item overlaps another item or violates room/door/window rules,
 * nudge it across a local spiral search to find the nearest valid spot.
 */
function repairFurniturePlacements(
  items: FurnitureInstance[],
  roomWidth: number,
  roomLength: number,
  openings: OpeningDef[],
): FurnitureInstance[] {
  const accepted: FurnitureInstance[] = [];
  const isRug = (f: FurnitureInstance) =>
    f.catalogItemId.includes('rug') || (f.category === 'decor' && f.catalogItemId.includes('mat'));

  const isSpotValid = (candidate: FurnitureInstance): boolean => {
    const testList = [...accepted, candidate];
    const report = validateGeometry(
      testList.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      { width: roomWidth, length: roomLength, openings },
    );
    return !report.issues.some((iss) => iss.ids.includes(candidate.id));
  };

  for (const item of items) {
    if (isRug(item)) {
      accepted.push(item);
      continue;
    }

    if (isSpotValid(item)) {
      accepted.push(item);
      continue;
    }

    // Try nudging in small increments around the AI's proposed spot
    let placed: FurnitureInstance | null = null;
    const radii = [0.2, 0.4, 0.65, 0.95, 1.3];
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7, 0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [-0.7, -0.7],
    ];

    outer: for (const r of radii) {
      for (const [dx, dz] of dirs) {
        const clamped = clampRotatedToRoom(
          item.position.x + dx * r,
          item.position.z + dz * r,
          item.dimensions.width,
          item.dimensions.depth,
          item.rotationY,
          roomWidth,
          roomLength,
        );
        const candidate: FurnitureInstance = { ...item, position: clamped };
        if (isSpotValid(candidate)) {
          placed = candidate;
          break outer;
        }
      }
    }

    if (placed) {
      accepted.push(placed);
      continue;
    }

    // Coarse room-wide grid search so valid furniture is not silently dropped in tight rooms
    let gridPlaced: FurnitureInstance | null = null;
    outerGrid: for (let gx = 0.4; gx <= roomWidth - 0.4; gx += 0.45) {
      for (let gz = 0.4; gz <= roomLength - 0.4; gz += 0.45) {
        const clamped = clampRotatedToRoom(
          gx,
          gz,
          item.dimensions.width,
          item.dimensions.depth,
          item.rotationY,
          roomWidth,
          roomLength,
        );
        const candidate: FurnitureInstance = { ...item, position: clamped };
        if (isSpotValid(candidate)) {
          gridPlaced = candidate;
          break outerGrid;
        }
      }
    }

    if (gridPlaced) {
      accepted.push(gridPlaced);
    }
  }

  // Never return empty if AI returned something
  return accepted.length > 0 ? accepted : items;
}

export function parseGroqResponse(
  raw: string,
  catalogue: CatalogueItem[],
  roomWidth: number,
  roomLength: number,
  openings: OpeningDef[] = [],
): Design {
  const jsonStr = extractJsonString(raw);

  let parsed: RawDesign;
  try {
    parsed = JSON.parse(jsonStr) as RawDesign;
  } catch (parseErr) {
    throw new Error(`Failed to parse AI JSON response: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
  }

  const catalogueMap = new Map(catalogue.map((c) => [c.id, c]));

  const rawFurniture: FurnitureInstance[] = (parsed.furniture ?? []).flatMap(
    (item: RawFurnitureItem): FurnitureInstance[] => {
      if (!item.catalogItemId) return [];
      const tmpl = catalogueMap.get(item.catalogItemId);
      if (!tmpl) return [];

      let rotY =
        typeof item.rotationY === 'number' && Number.isFinite(item.rotationY) ? item.rotationY : 0;
      // Snap near-cardinal rotations to exact canonical radians so wall-aligned items sit square
      const canonicalRots = [0, Math.PI / 2, -Math.PI / 2, Math.PI, -Math.PI];
      for (const c of canonicalRots) {
        if (Math.abs(rotY - c) < 0.12) {
          rotY = c === -Math.PI ? Math.PI : c;
          break;
        }
      }

      let w = tmpl.isResizable && item.dimensions?.width ? item.dimensions.width : tmpl.dimensions.width;
      let d = tmpl.isResizable && item.dimensions?.depth ? item.dimensions.depth : tmpl.dimensions.depth;

      // Ensure resizable items (e.g. rugs) never exceed the room's physical dimensions
      if (tmpl.isResizable) {
        const isRotated90 = Math.abs(Math.sin(rotY)) > 0.7;
        const maxAlongW = Math.max(0.8, (isRotated90 ? roomLength : roomWidth) - 0.3);
        const maxAlongD = Math.max(0.8, (isRotated90 ? roomWidth : roomLength) - 0.3);
        w = Number(Math.min(w, maxAlongW).toFixed(2));
        d = Number(Math.min(d, maxAlongD).toFixed(2));
      }

      const rawX =
        typeof item.position?.x === 'number' && Number.isFinite(item.position.x) ? item.position.x : roomWidth / 2;
      const rawZ =
        typeof item.position?.z === 'number' && Number.isFinite(item.position.z) ? item.position.z : roomLength / 2;

      const clamped = clampRotatedToRoom(rawX, rawZ, w, d, rotY, roomWidth, roomLength);

      return [
        {
          id: uuidv4(),
          catalogItemId: tmpl.id,
          name: item.name ?? tmpl.name,
          category: tmpl.category,
          position: clamped,
          rotationY: Number(rotY.toFixed(4)),
          dimensions: {
            width: w,
            depth: d,
            height: tmpl.dimensions.height,
          },
          modelPath: item.modelPath ?? tmpl.modelPath,
          color: item.color && /^#[0-9A-Fa-f]{6}$/.test(item.color) ? item.color : tmpl.defaultColor,
          price: tmpl.price,
          isResizable: tmpl.isResizable ?? false,
        },
      ];
    },
  );

  const furniture = repairFurniturePlacements(rawFurniture, roomWidth, roomLength, openings);

  const palette: PaletteSwatch[] = (parsed.palette ?? []).map((s) => ({
    name: s.name ?? 'Custom Accent',
    hex: s.hex && /^#[0-9A-Fa-f]{6}$/.test(s.hex) ? s.hex : '#D6CFC4',
  }));

  if (palette.length === 0) {
    palette.push(
      { name: 'Warm Ivory', hex: '#F2EBDD' },
      { name: 'Oatmeal Taupe', hex: '#D6CFC4' },
      { name: 'Terracotta Accent', hex: '#B5744C' },
      { name: 'Muted Olive', hex: '#596034' },
    );
  }

  return {
    styleName: parsed.styleName ?? 'Custom Architecture',
    summary: parsed.summary ?? 'A customized layout arranged for balanced circulation and natural illumination.',
    palette,
    furniture,
    designNotes: Array.isArray(parsed.designNotes) ? parsed.designNotes : [],
    roomColors: parseRoomColors(parsed.roomColors),
  };
}

// ─── Public API: Generate Design ──────────────────────────────────────────────

export interface GroqCallResult {
  design: Design;
  imagesUsed: number;
  model: string;
}

export async function generateDesign(req: GenerateDesignRequest): Promise<GroqCallResult> {
  const model = req.images.length ? config.groqVisionModel : config.groqModel;

  if (config.aiProvider !== 'groq') {
    console.log('[GroqService] No GROQ_API_KEY configured; utilizing RoomWise deterministic layout engine');
    return generateFallbackDesign(req);
  }

  const client = new OpenAI({
    apiKey: config.groqApiKey,
    baseURL: config.groqBaseUrl,
    timeout: config.aiTimeoutMs,
  });

  const reasoningOpt = model.includes('gpt-oss') ? { reasoning_effort: 'low' as const } : {};
  try {
    let prompt = buildDesignUserPrompt(req);
    if (req.preferences.budget !== undefined) {
      prompt += '\nMaximum total furniture cost: ' + req.preferences.budget + ' ' + (req.preferences.currency ?? '');
    }
    const imagePart = (image: GenerateDesignRequest['images'][number]) => ({
      type: 'image_url' as const,
      image_url: { url: 'data:' + image.mimeType + ';base64,' + image.data },
    });
    // The vision model supports three images per request.
    const fourth = req.images[3];
    if (fourth) {
      const description = await client.chat.completions.create({
        model, messages: [{ role: 'user', content: [
          { type: 'text', text: 'Describe furniture, materials, layout and palette in this ' + fourth.purpose },
          imagePart(fourth),
        ] }],
      });
      const details = description.choices[0]?.message.content;
      if (!details) throw new Error('Reference image description was empty.');
      prompt += '\nFourth reference image description: ' + details;
    }
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: buildDesignSystemInstruction() },
      { role: 'user', content: req.images.length ? [
        { type: 'text', text: prompt },
        ...req.images.slice(0, 3).flatMap(image => [
          { type: 'text' as const, text: image.purpose }, imagePart(image),
        ]),
      ] : prompt },
    ];
    let response;
    try {
      response = await client.chat.completions.create({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 2600,
        response_format: { type: 'json_object' },
        ...reasoningOpt,
      });
    } catch (jsonModeErr) {
      const msg = jsonModeErr instanceof Error ? jsonModeErr.message : String(jsonModeErr);
      // If Groq's strict json_object validator rejects (400), retry once in plain text mode and extract JSON locally
      if (msg.includes('400') || msg.toLowerCase().includes('validate json')) {
        console.warn('[GroqService] json_object validation failed (400), retrying without response_format...');
        response = await client.chat.completions.create({
          model,
          messages,
          temperature: 0.4,
          max_tokens: 2600,
          ...reasoningOpt,
        });
      } else {
        throw jsonModeErr;
      }
    }

    const rawText = response.choices[0]?.message?.content ?? '';
    const design = parseGroqResponse(
      rawText,
      req.catalogue,
      req.room.width,
      req.room.length,
      req.room.openings as OpeningDef[],
    );

    const total = design.furniture.reduce((sum, item) => sum + (item.price ?? 0), 0);
    if (req.preferences.budget !== undefined && total > req.preferences.budget) {
      const fallback = generateFallbackDesign(req);
      fallback.design.designNotes.push('Used the budget-constrained layout because the provider proposal exceeded the budget.');
      return fallback;
    }

    if (req.images.length > 0) {
      design.designNotes.push(
        `Layout informed by ${req.images.length} reference image(s).`,
      );
    }

    return {
      design,
      imagesUsed: req.images.length,
      model,
    };
  } catch (err) {
    console.warn('[GroqService] AI inference failed, executing deterministic fallback:', err instanceof Error ? err.message : err);
    const fallbackResult = generateFallbackDesign(req);
    fallbackResult.design.designNotes.push(
      `Note: Generated with RoomWise deterministic engine (${err instanceof Error ? err.message : 'AI unavailable'}).`,
    );
    return fallbackResult;
  }
}

// ─── Public API: Suggest Improvements for User's Room ─────────────────────────

export function parseSuggestionJson(
  rawText: string,
  catalogue: CatalogueItem[],
): DesignSuggestionReport {
  const parsed = JSON.parse(extractJsonString(rawText)) as Partial<DesignSuggestionReport>;
  const catMap = new Map(catalogue.map((c) => [c.id, c]));

  const validCategories = new Set(['layout', 'orientation', 'lighting', 'circulation', 'color', 'furniture']);
  const validPriorities = new Set(['high', 'medium', 'low']);

  const suggestions: DesignSuggestionItem[] = Array.isArray(parsed.suggestions)
    ? parsed.suggestions.map((s) => ({
        category: (validCategories.has(s.category) ? s.category : 'layout') as DesignSuggestionItem['category'],
        priority: (validPriorities.has(s.priority) ? s.priority : 'medium') as DesignSuggestionItem['priority'],
        title: s.title || 'Layout suggestion',
        detail: s.detail || '',
      }))
    : [];

  const recommendedAdditions: RecommendedAddition[] = Array.isArray(parsed.recommendedAdditions)
    ? parsed.recommendedAdditions
        .filter((a) => a.catalogItemId && catMap.has(a.catalogItemId))
        .slice(0, 4)
        .map((a) => ({
          catalogItemId: a.catalogItemId,
          name: a.name || catMap.get(a.catalogItemId)!.name,
          reason: a.reason || 'Complements your current layout.',
        }))
    : [];

  return {
    overallScore:
      typeof parsed.overallScore === 'number'
        ? Math.max(1, Math.min(10, Number(parsed.overallScore.toFixed(1))))
        : 7.5,
    headline: parsed.headline || 'Here is an architectural review of your current room.',
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    suggestions,
    recommendedAdditions,
  };
}

export async function suggestDesignImprovements(
  req: SuggestDesignRequest,
  geometryIssues: string[],
): Promise<{ report: DesignSuggestionReport; model: string }> {
  const model = config.groqModel;

  if (config.aiProvider !== 'groq') {
    return {
      report: generateFallbackSuggestions(req, geometryIssues),
      model: 'RoomWise Spatial Critic',
    };
  }

  const client = new OpenAI({
    apiKey: config.groqApiKey,
    baseURL: config.groqBaseUrl,
    timeout: config.aiTimeoutMs,
  });

  const { systemPrompt, userPrompt } = buildSuggestPrompts(req, geometryIssues);

  const reasoningOpt = model.includes('gpt-oss') ? { reasoning_effort: 'low' as const } : {};

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.45,
      max_tokens: 2048,
      response_format: { type: 'json_object' },
      ...reasoningOpt,
    });

    const rawText = response.choices[0]?.message?.content ?? '';
    return {
      report: parseSuggestionJson(rawText, req.catalogue),
      model,
    };
  } catch (err) {
    console.warn('[GroqService] Suggestion inference failed, using fallback critic:', err instanceof Error ? err.message : err);
    return {
      report: generateFallbackSuggestions(req, geometryIssues),
      model: 'RoomWise Spatial Critic',
    };
  }
}
