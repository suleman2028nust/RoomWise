/**
 * Frontend helper – call this from your React/Next.js app.
 *
 * Usage:
 *   import { generateDesign } from '@/lib/roomwiseApi';
 *   const result = await generateDesign(payload);
 *   // Preview result.design.furniture, then let the user click "Apply design"
 *   // before writing to the project store.
 *
 * Keep GEMINI_API_KEY out of any VITE_ / NEXT_PUBLIC_ variable – it stays
 * exclusively in the backend .env file.
 */

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001';

// ─── Types (copy / import from your project's shared types) ──────────────────

interface Opening {
  type: 'door' | 'window' | 'archway';
  wall: 'north' | 'south' | 'east' | 'west';
  offsetFromCorner: number;
  width: number;
}

interface Room {
  width: number;
  length: number;
  height: number;
  openings: Opening[];
}

interface Preferences {
  roomType: string;
  style: string;
  brief: string;
  budget?: number;
  currency?: string;
  maxFurnitureItems?: number;
}

interface CatalogueItem {
  id: string;
  name: string;
  category: string;
  dimensions: { width: number; depth: number; height: number };
  modelPath?: string;
  price?: number;
  defaultColor?: string;
  isResizable?: boolean;
}

interface ImagePayload {
  purpose: 'room-photo' | 'style-reference';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  /** Raw base64 WITHOUT a data-URL prefix */
  data: string;
}

export interface GenerateDesignPayload {
  room: Room;
  preferences: Preferences;
  catalogue: CatalogueItem[];
  images?: ImagePayload[];
}

// ─── Image conversion helpers ─────────────────────────────────────────────────

/**
 * Convert a File (from <input type="file">) to a base64 ImagePayload.
 * The data-URL prefix is stripped so the backend receives raw base64.
 */
export async function fileToImagePayload(
  file: File,
  purpose: 'room-photo' | 'style-reference',
): Promise<ImagePayload> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error(`Unsupported image type: ${file.type}`);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      // Strip the "data:<mimeType>;base64," prefix
      const base64 = dataUrl.split(',')[1];
      if (!base64) return reject(new Error('Failed to read file'));
      resolve({
        purpose,
        mimeType: file.type as ImagePayload['mimeType'],
        data: base64,
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// ─── Main API call ────────────────────────────────────────────────────────────

export async function generateDesign(payload: GenerateDesignPayload) {
  const response = await fetch(`${API_BASE}/api/design/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(
      (body as { error?: string }).error ?? `Server error ${response.status}`,
    );
  }

  return response.json();
  // Shape: { design, validation, meta }
  // → Preview design.furniture in the 2D/3D workspace.
  // → Only write to the project store after the user clicks "Apply design".
}
