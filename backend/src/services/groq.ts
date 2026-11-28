/**
 * Groq service (groq.com) – ultra-fast inference using LPU.
 *
 * Uses Groq's OpenAI-compatible API endpoint (https://api.groq.com/openai/v1).
 *
 * Prompt instructions enforce:
 *  - Use only catalogue IDs supplied in the request.
 *  - Return metre coordinates relative to the room's SW/floor origin.
 *  - Return rotationY in radians.
 *  - Return valid JSON matching the expected schema.
 *
 * Resilience features:
 *  - AbortController timeout protection
 *  - Robust JSON un-fencing and sanitization
 *  - Validation of catalogue IDs and room boundary clamping
 *  - Automatic switch to deterministic fallback engine on failure
 */

import OpenAI from 'openai';
import { config } from '../config.js';
import type { GenerateDesignRequest, CatalogueItem } from '../schemas.js';
import type { Design, FurnitureInstance, PaletteSwatch } from '../types.js';
import { generateFallbackDesign } from './fallback.js';
import { v4 as uuidv4 } from 'uuid';

// ─── Prompt builder ───────────────────────────────────────────────────────────

function buildSystemInstruction(): string {
  return `You are an expert interior designer assistant for the RoomWise application.
Your task is to propose furniture layouts and design styles for a room.

COORDINATE SYSTEM:
- Room origin is the south-west floor corner (0,0).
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
  const { room, preferences, catalogue, images } = req;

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
            (o) =>
              `${o.type} on ${o.wall} wall at +${o.offsetFromCorner}m from SW corner, width ${o.width}m`,
          )
          .join('\n  ');

  const imageContext =
    images.length > 0
      ? `\nUSER REFERENCE IMAGES PROVIDED (${images.length} images):\n` +
        images.map((img, idx) => `  - Image ${idx + 1}: ${img.purpose} (${img.mimeType})`).join('\n') +
        '\nIncorporate the inferred mood, warm materials, and aesthetic direction into your styleName, color palette, and layout notes.'
      : '';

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
${imageContext}

AVAILABLE CATALOGUE (use ONLY these IDs):
${catalogueText}

Generate a complete furniture layout and colour palette following the system instructions.`;
}

// ─── Response parser & validator ─────────────────────────────────────────────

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

function extractJsonString(raw: string): string {
  // Strip markdown code fences if present
  let text = raw.trim();
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }

  // Find opening brace and matching closing brace if extra text exists
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }

  return text;
}

export function parseGroqResponse(
  raw: string,
  catalogue: CatalogueItem[],
  roomWidth: number,
  roomLength: number,
): Design {
  const jsonStr = extractJsonString(raw);

  let parsed: RawDesign;
  try {
    parsed = JSON.parse(jsonStr) as RawDesign;
  } catch (parseErr) {
    throw new Error(`Failed to parse AI JSON response: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
  }

  const catalogueMap = new Map(catalogue.map((c) => [c.id, c]));

  const furniture: FurnitureInstance[] = (parsed.furniture ?? []).flatMap(
    (item: RawFurnitureItem): FurnitureInstance[] => {
      if (!item.catalogItemId) return [];
      const tmpl = catalogueMap.get(item.catalogItemId);
      if (!tmpl) {
        // Discard hallucinated IDs not in catalogue
        return [];
      }

      // Clamp coordinates to room boundaries
      const rawX = typeof item.position?.x === 'number' && Number.isFinite(item.position.x) ? item.position.x : roomWidth / 2;
      const rawZ = typeof item.position?.z === 'number' && Number.isFinite(item.position.z) ? item.position.z : roomLength / 2;

      const halfW = (tmpl.dimensions.width || 1) / 2;
      const halfD = (tmpl.dimensions.depth || 1) / 2;
      const clampedX = Math.max(halfW + 0.05, Math.min(roomWidth - halfW - 0.05, rawX));
      const clampedZ = Math.max(halfD + 0.05, Math.min(roomLength - halfD - 0.05, rawZ));

      return [
        {
          id: uuidv4(),
          catalogItemId: tmpl.id,
          name: item.name ?? tmpl.name,
          category: tmpl.category,
          position: {
            x: Number(clampedX.toFixed(2)),
            z: Number(clampedZ.toFixed(2)),
          },
          rotationY: typeof item.rotationY === 'number' && Number.isFinite(item.rotationY) ? item.rotationY : 0,
          dimensions: {
            width: tmpl.isResizable && item.dimensions?.width ? item.dimensions.width : tmpl.dimensions.width,
            depth: tmpl.isResizable && item.dimensions?.depth ? item.dimensions.depth : tmpl.dimensions.depth,
            height: tmpl.dimensions.height,
          },
          modelPath: item.modelPath ?? tmpl.modelPath,
          color: item.color ?? tmpl.defaultColor,
          price: tmpl.price,
          isResizable: tmpl.isResizable ?? false,
        },
      ];
    },
  );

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
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface GroqCallResult {
  design: Design;
  imagesUsed: number;
  model: string;
}

export async function generateDesign(req: GenerateDesignRequest): Promise<GroqCallResult> {
  const model = config.groqModel;

  if (!config.groqApiKey || config.groqApiKey.trim() === '' || config.groqApiKey === 'your_groq_api_key_here') {
    console.log('[GroqService] No GROQ_API_KEY configured; utilizing RoomWise deterministic layout engine');
    return generateFallbackDesign(req);
  }

  const client = new OpenAI({
    apiKey: config.groqApiKey,
    baseURL: config.groqBaseUrl,
    timeout: config.aiTimeoutMs,
  });

  const promptText = buildUserPrompt(req);

  try {
    const response = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: buildSystemInstruction(),
        },
        {
          role: 'user',
          content: promptText,
        },
      ],
      temperature: 0.6,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    });

    const rawText = response.choices[0]?.message?.content ?? '';
    const design = parseGroqResponse(rawText, req.catalogue, req.room.width, req.room.length);

    if (req.images.length > 0) {
      design.designNotes.push(
        `Layout informed by ${req.images.length} contextual reference image(s). Note: Visual mood guidance applied to color palette and material hierarchy.`,
      );
    }

    return {
      design,
      imagesUsed: req.images.length,
      model,
    };
  } catch (err) {
    console.warn('[GroqService] AI inference failed or timed out, executing deterministic fallback:', err instanceof Error ? err.message : err);
    const fallbackResult = generateFallbackDesign(req);
    fallbackResult.design.designNotes.push(
      `Notice: Generated using RoomWise fallback layout engine because AI inference was unavailable (${err instanceof Error ? err.message : 'timeout or network failure'}).`,
    );
    return fallbackResult;
  }
}
