import {
  GenerateDesignResponse,
  ImagePayload,
  RoomDimensions,
  RoomOpening,
  DesignPreferences,
  FurnitureInstance,
} from '@/types/roomwise';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface GenerateDesignPayload {
  room: {
    width: number;
    length: number;
    height: number;
    openings: Array<{
      type: 'door' | 'window' | 'archway';
      wall: 'north' | 'south' | 'east' | 'west';
      offsetFromCorner: number;
      width: number;
    }>;
  };
  preferences: {
    roomType: string;
    style: string;
    brief: string;
    budget?: number;
    currency?: string;
    maxFurnitureItems?: number;
  };
  catalogue: Array<{
    id: string;
    name: string;
    category: string;
    dimensions: { width: number; depth: number; height: number };
    modelPath?: string;
    price?: number;
    defaultColor?: string;
    isResizable?: boolean;
  }>;
  images?: ImagePayload[];
}

/** Check if backend server is responsive */
export async function checkBackendHealth(): Promise<{ status: string; model?: string } | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

/** Convert a File object to clean base64 image data (without prefix) */
export async function fileToImagePayload(
  file: File,
  purpose: 'room-photo' | 'style-reference',
): Promise<ImagePayload> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error(`File type ${file.type} is not supported. Use JPG, PNG, or WebP.`);
  }

  // Max 5MB per image
  if (file.size > 5 * 1024 * 1024) {
    throw new Error(`Image size is too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Limit is 5MB.`);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64Data = result.split(',')[1];
      if (!base64Data) {
        return reject(new Error('Failed to encode image to base64'));
      }
      resolve({
        purpose,
        mimeType: file.type as ImagePayload['mimeType'],
        data: base64Data,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/** Call POST /api/design/generate */
export async function generateAIDesign(
  room: RoomDimensions,
  openings: RoomOpening[],
  preferences: DesignPreferences,
  images: ImagePayload[] = [],
): Promise<GenerateDesignResponse> {
  const cataloguePayload = FURNITURE_CATALOG.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    dimensions: item.dimensions,
    modelPath: item.modelPath,
    price: item.price,
    defaultColor: item.defaultColor,
    isResizable: item.isResizable,
  }));

  const payload: GenerateDesignPayload = {
    room: {
      width: Number(room.width.toFixed(2)),
      length: Number(room.length.toFixed(2)),
      height: Number(room.height.toFixed(2)),
      openings: openings.map((o) => ({
        type: o.type,
        wall: o.wall,
        offsetFromCorner: Number(o.offsetFromCorner.toFixed(2)),
        width: Number(o.width.toFixed(2)),
      })),
    },
    preferences: {
      roomType: preferences.roomType || 'Bedroom',
      style: preferences.style || 'Warm Minimalist',
      brief: preferences.brief || 'A balanced, functional room arrangement with clean pathways.',
      budget: preferences.budget,
      currency: preferences.currency || 'USD',
      maxFurnitureItems: preferences.maxFurnitureItems || 8,
    },
    catalogue: cataloguePayload,
    images: images.slice(0, 4),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000); // 45s timeout

  try {
    const response = await fetch(`${API_BASE}/api/design/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorMsg = `Server error ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson.error) {
          errorMsg = errJson.details ? `${errJson.error}: ${errJson.details}` : errJson.error;
        }
      } catch {
        // use default error message
      }
      throw new Error(errorMsg);
    }

    const data: GenerateDesignResponse = await response.json();

    if (!data.design || !Array.isArray(data.design.furniture)) {
      throw new Error('AI returned an invalid layout format.');
    }

    return data;
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI generation timed out (45s). Please check your backend connection and try again.');
    }
    if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
      throw new Error(
        `Unable to reach RoomWise backend at ${API_BASE}. Please ensure the server is running on http://localhost:3001.`,
      );
    }
    throw err;
  }
}
