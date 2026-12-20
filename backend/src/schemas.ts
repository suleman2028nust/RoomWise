import { z } from 'zod';

// ─── Sub-schemas ──────────────────────────────────────────────────────────────

const OpeningSchema = z.object({
  /** 'door' | 'window' | 'archway' */
  type: z.enum(['door', 'window', 'archway']),
  /** Wall the opening is on: 'north' | 'south' | 'east' | 'west' */
  wall: z.enum(['north', 'south', 'east', 'west']),
  /** Distance from the room's south-west corner along that wall (metres) */
  offsetFromCorner: z.number().nonnegative(),
  /** Opening width in metres */
  width: z.number().positive(),
  /** Optional opening height in metres */
  height: z.number().positive().optional(),
});

const RoomSchema = z.object({
  width: z.number().positive().describe('Room width in metres (x-axis)'),
  length: z.number().positive().describe('Room length in metres (z-axis)'),
  height: z.number().positive().describe('Ceiling height in metres'),
  openings: z.array(OpeningSchema).default([]),
  /** Current wall color (global) so AI knows the existing surface state */
  wallColor: z.string().optional(),
  /** Per-wall colors so AI can evolve or complement existing scheme */
  wallColors: z.object({
    north: z.string().optional(),
    south: z.string().optional(),
    east: z.string().optional(),
    west: z.string().optional(),
  }).optional(),
  /** Current wallpaper / wall texture */
  wallTexture: z.string().optional(),
  /** Current floor color */
  floorColor: z.string().optional(),
  /** Current flooring material */
  floorMaterial: z.string().optional(),
}).superRefine((room, ctx) => {
  room.openings.forEach((opening, index) => {
    const length = ['north', 'south'].includes(opening.wall) ? room.width : room.length;
    if (opening.offsetFromCorner + opening.width > length + 1e-9) {
      ctx.addIssue({ code: 'custom', path: ['openings', index], message: 'Opening extends beyond its wall.' });
    }
  });
});

const PreferencesSchema = z.object({
  roomType: z.string().min(1),
  style: z.string().min(1),
  brief: z.string().min(1),
  budget: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  maxFurnitureItems: z.number().int().min(1).max(25).optional(),
});

const CatalogueItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  dimensions: z.object({
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
  }),
  modelPath: z.string().optional(),
  price: z.number().nonnegative().optional(),
  defaultColor: z.string().optional(),
  isResizable: z.boolean().default(false),
});

const ImageSchema = z.object({
  /** Semantic purpose – guides how Gemini should interpret the image */
  purpose: z.enum(['room-photo', 'style-reference']),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  /** Raw base64 image data WITHOUT a data-URL prefix (no "data:image/...;base64,") */
  data: z.string().min(1),
});

const PlacedFurnitureSchema = z.object({
  supportId: z.string().optional(),
  elevation: z.number().nonnegative().optional(),
  id: z.string().min(1),
  catalogItemId: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  position: z.object({
    x: z.number(),
    z: z.number(),
  }),
  rotationY: z.number(),
  dimensions: z.object({
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
  }),
  color: z.string().optional(),
  price: z.number().nonnegative().optional(),
});

// ─── Top-level request schemas ────────────────────────────────────────────────

export const GenerateDesignRequestSchema = z.object({
  localPlanner: z.boolean().optional(),
  variation: z.number().int().min(0).max(1_000_000).optional(),
  room: RoomSchema,
  preferences: PreferencesSchema,
  catalogue: z.array(CatalogueItemSchema).min(1),
  /** Existing furniture already placed by the user (for context-aware editing) */
  currentFurniture: z.array(PlacedFurnitureSchema).default([]),
  /**
   * 'enhance': preserve currentFurniture and only add/modify what the user asked for.
   * 'replace': design a completely fresh layout from scratch.
   * 'auto': infer from currentFurniture & brief.
   */
  designMode: z.enum(['auto', 'enhance', 'replace']).default('auto'),
  /** Up to 4 optional context images */
  images: z.array(ImageSchema).max(4).default([]),
});

export type GenerateDesignRequest = z.infer<typeof GenerateDesignRequestSchema>;
export type CatalogueItem = z.infer<typeof CatalogueItemSchema>;

export const SuggestDesignRequestSchema = z.object({
  localPlanner: z.boolean().optional(),
  room: RoomSchema,
  preferences: PreferencesSchema.partial().extend({
    roomType: z.string().min(1).default('Bedroom'),
    style: z.string().min(1).default('Warm Minimalist'),
    brief: z.string().default(''),
  }),
  currentFurniture: z.array(PlacedFurnitureSchema).default([]),
  catalogue: z.array(CatalogueItemSchema).min(1),
  question: z.string().max(600).optional(),
});

export type SuggestDesignRequest = z.infer<typeof SuggestDesignRequestSchema>;
export type PlacedFurnitureInput = z.infer<typeof PlacedFurnitureSchema>;
