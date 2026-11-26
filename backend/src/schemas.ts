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
});

const RoomSchema = z.object({
  width: z.number().positive().describe('Room width in metres (x-axis)'),
  length: z.number().positive().describe('Room length in metres (z-axis)'),
  height: z.number().positive().describe('Ceiling height in metres'),
  openings: z.array(OpeningSchema).default([]),
});

const PreferencesSchema = z.object({
  roomType: z.string().min(1),
  style: z.string().min(1),
  brief: z.string().min(1),
  budget: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  maxFurnitureItems: z.number().int().positive().optional(),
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

// ─── Top-level request schema ─────────────────────────────────────────────────

export const GenerateDesignRequestSchema = z.object({
  room: RoomSchema,
  preferences: PreferencesSchema,
  catalogue: z.array(CatalogueItemSchema).min(1),
  /** Up to 4 optional context images */
  images: z.array(ImageSchema).max(4).default([]),
});

export type GenerateDesignRequest = z.infer<typeof GenerateDesignRequestSchema>;
export type CatalogueItem = z.infer<typeof CatalogueItemSchema>;
