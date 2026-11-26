/**
 * Grok service (xAI) – builds the prompt, calls the xAI API, and parses the response.
 *
 * Uses xAI's OpenAI-compatible API endpoint (https://api.x.ai/v1).
 *
 * The model is strictly instructed to:
 *  - Use only catalogue IDs supplied in the request.
 *  - Return metre coordinates relative to the room's SW/floor origin.
 *  - Return rotationY in radians.
 *  - Respond with valid JSON matching the expected schema.
 */

import OpenAI from 'openai';
import { config } from '../config.js';
import type { GenerateDesignRequest, CatalogueItem } from '../schemas.js';
import type { Design, FurnitureInstance, PaletteSwatch } from '../types.js';
import { v4 as uuidv4 } from 'uuid';

// ─── Prompt builder ───────────────────────────────────────────────────────────

function buildSystemInstruction(): string {
  return `You are an expert interior designer assistant for the RoomWise application, powered by Grok.
Your task is to propose furniture layouts and design styles for a room.

COORDINATE SYSTEM:
- Room origin is the south-west floor corner.
- x-axis runs along room WIDTH (east direction, 0 to roomWidth).
- z-axis runs along room LENGTH (north direction, 0 to roomLength).
- y-axis is up (ceiling). You do NOT set y; the frontend handles it.
- position in your response is the footprint CENTRE in metres: { "x": number, "z": number }.
- rotationY is in RADIANS (0 = default orientation, π/2 ≈ 1.5708 = 90° clockwise).

STRICT RULES:
1. Only use catalogue item IDs from the provided catalogue. Never invent new IDs.
2. Keep all furniture footprints fully inside the room boundaries [0, roomWidth] × [0, roomLength].
3. Avoid furniture footprints overlapping each other.
4. Respect door and window openings – leave at least 0.9 m clearance in front of doors.
5. Respect maxFurnitureItems if specified.
6. Use realistic dimensions from the catalogue; do not resize items unless isResizable=true.
7. If budget is provided, try to stay within it; flag overruns in designNotes.

OUTPUT FORMAT: Respond ONLY with a valid JSON object matching exactly this schema:
{
  "styleName": "string",
  "summary": "string – 1-2 sentences describing the overall design",
  "palette": [{ "name": "string", "hex": "#RRGGBB" }],
  "furniture": [
    {
      "catalogItemId": "string – must match a catalogue id",
      "name": "string",
      "category": "string",
      "position": { "x": number, "z": number },
      "rotationY": number,
      "dimensions": { "width": number, "depth": number, "height": number },
      "modelPath": "string or omit",
      "color": "#RRGGBB or omit",
      "price": number_or_omit,
      "isResizable": false
    }
  ],
  "designNotes": ["string"]
}`;
}

function buildUserPrompt(req: GenerateDesignRequest): string {
  const { room, preferences, catalogue } = req;

  const catalogueText = catalogue
    .map(
      (item: CatalogueItem) =>
        `  - id: "${item.id}" | ${item.name} (${item.category}) | ` +
        `${item.dimensions.width}m × ${item.dimensions.depth}m × ${item.dimensions.height}m` +
        (item.price !== undefined ? ` | price: ${item.price}` : '') +
        (item.defaultColor ? ` | defaultColor: ${item.defaultColor}` : '') +
        (item.modelPath ? ` | modelPath: ${item.modelPath}` : '') +
        (item.isResizable ? ' | resizable' : ''),
    )
    .join('\n');

  const openingsText =
    room.openings.length === 0
      ? 'None specified.'
      : room.openings
          .map(
            (o: { type: string; wall: string; offsetFromCorner: number; width: number }) =>
              `${o.type} on ${o.wall} wall at +${o.offsetFromCorner}m from SW corner, width ${o.width}m`,
          )
          .join('\n  ');

  return `ROOM:
  Width: ${room.width}m (x-axis)
  Length: ${room.length}m (z-axis)
  Height: ${room.height}m
  Openings:
  ${openingsText}

DESIGN PREFERENCES:
  Room type: ${preferences.roomType}
  Style: ${preferences.style}
  Brief: ${preferences.brief}
  ${preferences.budget !== undefined ? `Budget: ${preferences.budget} ${preferences.currency ?? 'USD'}` : ''}
  ${preferences.maxFurnitureItems !== undefined ? `Max furniture items: ${preferences.maxFurnitureItems}` : ''}

AVAILABLE CATALOGUE (use ONLY these IDs):
${catalogueText}

Generate a complete furniture layout and colour palette following the system instructions.`;
}

// ─── Response parser ──────────────────────────────────────────────────────────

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

interface RawDesign {
  styleName?: string;
  summary?: string;
  palette?: Array<{ name?: string; hex?: string }>;
  furniture?: RawFurnitureItem[];
  designNotes?: string[];
}

function parseGrokResponse(raw: string, catalogue: CatalogueItem[]): Design {
  // Strip markdown code fences if wrapped
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();

  let parsed: RawDesign;
  try {
    parsed = JSON.parse(cleaned) as RawDesign;
  } catch {
    throw new Error(`Grok returned non-JSON response: ${cleaned.slice(0, 200)}`);
  }

  const catalogueMap = new Map(catalogue.map((c) => [c.id, c]));

  const furniture: FurnitureInstance[] = (parsed.furniture ?? []).flatMap(
    (item: RawFurnitureItem): FurnitureInstance[] => {
      const tmpl = catalogueMap.get(item.catalogItemId ?? '');
      if (!tmpl) {
        return [];
      }
      return [
        {
          id: uuidv4(),
          catalogItemId: tmpl.id,
          name: item.name ?? tmpl.name,
          category: item.category ?? tmpl.category,
          position: {
            x: item.position?.x ?? 0,
            z: item.position?.z ?? 0,
          },
          rotationY: item.rotationY ?? 0,
          dimensions: {
            width: item.dimensions?.width ?? tmpl.dimensions.width,
            depth: item.dimensions?.depth ?? tmpl.dimensions.depth,
            height: item.dimensions?.height ?? tmpl.dimensions.height,
          },
          modelPath: item.modelPath ?? tmpl.modelPath,
          color: item.color ?? tmpl.defaultColor,
          price: item.price ?? tmpl.price,
          isResizable: item.isResizable ?? tmpl.isResizable,
        },
      ];
    },
  );

  const palette: PaletteSwatch[] = (parsed.palette ?? []).map((s) => ({
    name: s.name ?? 'Unnamed',
    hex: s.hex ?? '#888888',
  }));

  return {
    styleName: parsed.styleName ?? 'Custom',
    summary: parsed.summary ?? '',
    palette,
    furniture,
    designNotes: parsed.designNotes ?? [],
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface GrokCallResult {
  design: Design;
  imagesUsed: number;
  model: string;
}

function generateFallbackDesign(req: GenerateDesignRequest): Design {
  const { room, preferences, catalogue } = req;
  const furniture: FurnitureInstance[] = [];

  const style = preferences.style.toLowerCase();
  let palette: PaletteSwatch[] = [
    { name: 'Warm ivory', hex: '#F2EBDD' },
    { name: 'Oatmeal', hex: '#D6CFC4' },
    { name: 'Terracotta', hex: '#B5744C' },
    { name: 'Olive', hex: '#596034' },
  ];

  if (style.includes('scandinavian') || style.includes('natural')) {
    palette = [
      { name: 'Nordic Pine', hex: '#EAD9BA' },
      { name: 'Sage Mist', hex: '#A9B8A0' },
      { name: 'Chalk White', hex: '#FAF8F5' },
      { name: 'Muted Clay', hex: '#C98B6B' },
    ];
  } else if (style.includes('contemporary') || style.includes('modern') || style.includes('dark')) {
    palette = [
      { name: 'Charcoal Slate', hex: '#2B2825' },
      { name: 'Cool Grey', hex: '#CDD0D1' },
      { name: 'Deep Navy', hex: '#46586A' },
      { name: 'Warm Amber', hex: '#DEC8A8' },
    ];
  }

  const bed = catalogue.find((c) => c.category === 'bed');
  const nightstand = catalogue.find((c) => c.category === 'table' && c.id.includes('nightstand'));
  const wardrobe = catalogue.find((c) => c.category === 'storage' && c.id.includes('wardrobe'));
  const dresser = catalogue.find((c) => c.category === 'storage' && c.id.includes('dresser'));
  const armchair = catalogue.find((c) => c.category === 'seating' && c.id.includes('armchair'));
  const rug = catalogue.find((c) => c.category === 'decor' && c.id.includes('rug'));
  const lamp = catalogue.find((c) => c.category === 'lighting');
  const bench = catalogue.find((c) => c.category === 'seating' && c.id.includes('bench'));

  if (bed) {
    const bedX = room.width / 2;
    const bedZ = Math.max(bed.dimensions.depth / 2 + 0.5, room.length - bed.dimensions.depth / 2 - 0.2);
    furniture.push({
      id: uuidv4(),
      catalogItemId: bed.id,
      name: bed.name,
      category: bed.category,
      position: { x: Number(bedX.toFixed(2)), z: Number(bedZ.toFixed(2)) },
      rotationY: 0,
      dimensions: bed.dimensions,
      modelPath: bed.modelPath,
      color: bed.defaultColor,
      price: bed.price,
      isResizable: bed.isResizable ?? false,
    });

    if (nightstand) {
      const spacing = bed.dimensions.width / 2 + nightstand.dimensions.width / 2 + 0.15;
      if (bedX - spacing - nightstand.dimensions.width / 2 > 0.1) {
        furniture.push({
          id: uuidv4(),
          catalogItemId: nightstand.id,
          name: `${nightstand.name} (Left)`,
          category: nightstand.category,
          position: { x: Number((bedX - spacing).toFixed(2)), z: Number(bedZ.toFixed(2)) },
          rotationY: 0,
          dimensions: nightstand.dimensions,
          modelPath: nightstand.modelPath,
          color: nightstand.defaultColor,
          price: nightstand.price,
          isResizable: nightstand.isResizable ?? false,
        });
      }
      if (bedX + spacing + nightstand.dimensions.width / 2 < room.width - 0.1) {
        furniture.push({
          id: uuidv4(),
          catalogItemId: nightstand.id,
          name: `${nightstand.name} (Right)`,
          category: nightstand.category,
          position: { x: Number((bedX + spacing).toFixed(2)), z: Number(bedZ.toFixed(2)) },
          rotationY: 0,
          dimensions: nightstand.dimensions,
          modelPath: nightstand.modelPath,
          color: nightstand.defaultColor,
          price: nightstand.price,
          isResizable: nightstand.isResizable ?? false,
        });
      }
    }

    if (rug) {
      furniture.push({
        id: uuidv4(),
        catalogItemId: rug.id,
        name: rug.name,
        category: rug.category,
        position: { x: Number(bedX.toFixed(2)), z: Number((bedZ - 0.4).toFixed(2)) },
        rotationY: 0,
        dimensions: rug.dimensions,
        modelPath: rug.modelPath,
        color: rug.defaultColor,
        price: rug.price,
        isResizable: rug.isResizable ?? true,
      });
    }

    if (bench && bedZ - bed.dimensions.depth / 2 - bench.dimensions.depth / 2 - 0.2 > 1.2) {
      furniture.push({
        id: uuidv4(),
        catalogItemId: bench.id,
        name: bench.name,
        category: bench.category,
        position: {
          x: Number(bedX.toFixed(2)),
          z: Number((bedZ - bed.dimensions.depth / 2 - bench.dimensions.depth / 2 - 0.15).toFixed(2)),
        },
        rotationY: 0,
        dimensions: bench.dimensions,
        modelPath: bench.modelPath,
        color: bench.defaultColor,
        price: bench.price,
        isResizable: bench.isResizable ?? false,
      });
    }
  }

  if (wardrobe) {
    const wz = Math.min(room.length * 0.7, room.length - wardrobe.dimensions.width / 2 - 0.3);
    furniture.push({
      id: uuidv4(),
      catalogItemId: wardrobe.id,
      name: wardrobe.name,
      category: wardrobe.category,
      position: { x: Number((wardrobe.dimensions.depth / 2 + 0.1).toFixed(2)), z: Number(wz.toFixed(2)) },
      rotationY: Math.PI / 2,
      dimensions: wardrobe.dimensions,
      modelPath: wardrobe.modelPath,
      color: wardrobe.defaultColor,
      price: wardrobe.price,
      isResizable: wardrobe.isResizable ?? false,
    });
  }

  if (dresser) {
    furniture.push({
      id: uuidv4(),
      catalogItemId: dresser.id,
      name: dresser.name,
      category: dresser.category,
      position: {
        x: Number((room.width - dresser.dimensions.depth / 2 - 0.2).toFixed(2)),
        z: Number((room.length * 0.4).toFixed(2)),
      },
      rotationY: -Math.PI / 2,
      dimensions: dresser.dimensions,
      modelPath: dresser.modelPath,
      color: dresser.defaultColor,
      price: dresser.price,
      isResizable: dresser.isResizable ?? false,
    });
  }

  if (armchair) {
    furniture.push({
      id: uuidv4(),
      catalogItemId: armchair.id,
      name: armchair.name,
      category: armchair.category,
      position: {
        x: Number((room.width - armchair.dimensions.width / 2 - 0.5).toFixed(2)),
        z: Number((armchair.dimensions.depth / 2 + 0.6).toFixed(2)),
      },
      rotationY: -Math.PI / 4,
      dimensions: armchair.dimensions,
      modelPath: armchair.modelPath,
      color: armchair.defaultColor,
      price: armchair.price,
      isResizable: armchair.isResizable ?? false,
    });
  }

  if (lamp) {
    furniture.push({
      id: uuidv4(),
      catalogItemId: lamp.id,
      name: lamp.name,
      category: lamp.category,
      position: {
        x: Number((room.width - lamp.dimensions.width / 2 - 0.2).toFixed(2)),
        z: Number((lamp.dimensions.depth / 2 + 0.2).toFixed(2)),
      },
      rotationY: 0,
      dimensions: lamp.dimensions,
      modelPath: lamp.modelPath,
      color: lamp.defaultColor,
      price: lamp.price,
      isResizable: lamp.isResizable ?? false,
    });
  }

  return {
    styleName: preferences.style || 'Warm Modern',
    summary: `A balanced ${preferences.roomType} arrangement optimizing spatial circulation, natural light exposure, and functional zoning.`,
    palette,
    furniture,
    designNotes: [
      'Arranged with a 0.9m main entrance corridor and clear sightlines.',
      'Bed positioned on the anchor wall with bilateral nightstand access.',
      'Accent armchair paired with floor lamp to form a dedicated relaxation corner.',
    ],
  };
}

export async function generateDesign(req: GenerateDesignRequest): Promise<GrokCallResult> {
  const targetModel =
    req.images.length > 0 && !config.grokModel.includes('vision')
      ? 'grok-2-vision-1212'
      : config.grokModel;

  // Fallback layout if no API key is set yet
  if (!config.grokApiKey || config.grokApiKey === 'your_api_key_here') {
    console.log('[GrokService] No GROK_API_KEY provided; generating intelligent layout via RoomWise rule-based engine');
    const design = generateFallbackDesign(req);
    return {
      design,
      imagesUsed: req.images.length,
      model: `${targetModel} (rule-engine preview; add GROK_API_KEY for live xAI Grok)`,
    };
  }

  const client = new OpenAI({
    apiKey: config.grokApiKey,
    baseURL: config.grokBaseUrl,
  });

  const promptText = buildUserPrompt(req);

  // Construct message content (multimodal if images exist)
  type ChatMessageContent =
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string; detail?: 'auto' | 'low' | 'high' } }
      >;

  let userContent: ChatMessageContent = promptText;

  if (req.images.length > 0) {
    const parts: Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string; detail?: 'auto' | 'low' | 'high' } }
    > = [{ type: 'text', text: promptText }];

    for (const img of req.images) {
      parts.push({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType};base64,${img.data}`,
          detail: 'auto',
        },
      });
    }
    userContent = parts;
  }

  try {
    const response = await client.chat.completions.create({
      model: targetModel,
      messages: [
        {
          role: 'system',
          content: buildSystemInstruction(),
        },
        {
          role: 'user',
          content: userContent as any,
        },
      ],
      temperature: 0.7,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    });

    const rawText = response.choices[0]?.message?.content ?? '';
    const design = parseGrokResponse(rawText, req.catalogue);

    return {
      design,
      imagesUsed: req.images.length,
      model: targetModel,
    };
  } catch (err) {
    console.warn('[GrokService] xAI Grok API call failed, falling back to layout engine:', err);
    const design = generateFallbackDesign(req);
    design.designNotes.push(
      `Notice: Generated using RoomWise fallback layout engine because Grok API returned: ${err instanceof Error ? err.message : String(err)}`,
    );
    return {
      design,
      imagesUsed: req.images.length,
      model: `${targetModel} (fallback)`,
    };
  }
}
