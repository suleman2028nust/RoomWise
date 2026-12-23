import {
  GenerateDesignResponse,
  SuggestDesignResponse,
  ImagePayload,
  RoomDimensions,
  RoomOpening,
  DesignPreferences,
  FurnitureInstance,
} from '@/types/roomwise';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';

export const configuredBackendUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
export const backendUrl = configuredBackendUrl || 'http://localhost:3001';

export interface GenerateDesignPayload {
  localPlanner?: boolean;
  variation?: number;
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
    /** Current wall colors so the AI knows existing surface state */
    wallColor?: string;
    wallColors?: Partial<Record<'north' | 'south' | 'east' | 'west', string>>;
    wallTexture?: string;
    /** Current floor color & material */
    floorColor?: string;
    floorMaterial?: string;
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
  currentFurniture?: Array<{
    id: string;
    catalogItemId: string;
    name: string;
    category: string;
    position: { x: number; z: number };
    rotationY: number;
    dimensions: { width: number; depth: number; height: number };
    color?: string;
    price?: number;
  }>;
  designMode?: 'auto' | 'enhance' | 'replace';
}

/** Check if backend server is responsive */
export async function checkBackendHealth(): Promise<{
  status: string;
  provider?: string;
  model?: string;
} | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${backendUrl}/api/health`, {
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

// Keep the sequence across new projects and reloads without storing photos.
function nextVariation(roomType: string) {
  try {
    const key = 'roomwise_variation_' + roomType.trim().toLowerCase();
    const previous = Number(localStorage.getItem(key));
    const index = Number.isInteger(previous) && previous >= 0 ? previous % 20 : 0;
    localStorage.setItem(key, String((index + 1) % 20));
    return index;
  } catch {
    return undefined; // The server also rotates layouts for stateless clients.
  }
}

/** Call POST /api/design/generate */
export async function generateAIDesign(
  room: RoomDimensions,
  openings: RoomOpening[],
  preferences: DesignPreferences,
  images: ImagePayload[] = [],
  currentFurniture: FurnitureInstance[] = [],
  designMode: 'auto' | 'enhance' | 'replace' = 'auto',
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
      // Pass current surface colors & textures so AI can build on or evolve them
      ...(room.wallColor ? { wallColor: room.wallColor } : {}),
      ...(room.wallColors && Object.keys(room.wallColors).length > 0 ? { wallColors: room.wallColors } : {}),
      ...(room.wallTexture ? { wallTexture: room.wallTexture } : {}),
      ...(room.floorColor ? { floorColor: room.floorColor } : {}),
      ...(room.floorMaterial ? { floorMaterial: room.floorMaterial } : {}),
    },
    preferences: {
      roomType: preferences.roomType || 'Bedroom',
      style: preferences.style || 'Warm Minimalist',
      brief: preferences.brief || 'A balanced, functional room arrangement with clean pathways.',
      budget: preferences.budget,
      currency: preferences.currency,
      maxFurnitureItems: Math.max(1, Math.min(25, preferences.maxFurnitureItems ?? 8)),
    },
    catalogue: cataloguePayload,
    currentFurniture: currentFurniture.map((f) => ({
      id: f.id,
      catalogItemId: f.catalogItemId,
      supportId: f.supportId,
      elevation: f.elevation,
      name: f.name,
      category: f.category,
      position: f.position,
      rotationY: f.rotationY,
      dimensions: f.dimensions,
      color: f.color,
      price: f.price,
    })),
    designMode,
    variation: designMode === 'replace' ? nextVariation(preferences.roomType) : undefined,
    localPlanner: images.length === 0,
    images: images.slice(0, 4),
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000); // 45s timeout

  try {
    const response = await fetch(`${backendUrl}/api/design/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 413) {
        throw new Error('The design request is too large. Try removing a reference photo or uploading a smaller image.');
      }
      let errorMsg = `Server error ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson.error) {
          const details = errJson.details;
          const messages = typeof details === 'string' ? [details] : [
            ...(details?.formErrors ?? []),
            ...Object.values(details?.fieldErrors ?? {}).flat(),
          ];
          errorMsg = [errJson.error, ...messages].join(' ');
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
        `Unable to reach RoomWise backend at ${backendUrl}. Check that the backend is running and allows this site's origin.`,
      );
    }
    throw err;
  }
}

/** Call POST /api/design/suggest to review the user's current room layout */
export async function suggestAIDesign(
  room: RoomDimensions,
  openings: RoomOpening[],
  preferences: DesignPreferences,
  currentFurniture: FurnitureInstance[],
  question?: string,
): Promise<SuggestDesignResponse> {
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

  const payload = {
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
      ...(room.wallColor ? { wallColor: room.wallColor } : {}),
      ...(room.wallColors && Object.keys(room.wallColors).length > 0 ? { wallColors: room.wallColors } : {}),
      ...(room.wallTexture ? { wallTexture: room.wallTexture } : {}),
      ...(room.floorColor ? { floorColor: room.floorColor } : {}),
      ...(room.floorMaterial ? { floorMaterial: room.floorMaterial } : {}),
    },
    preferences: {
      roomType: preferences.roomType || 'Bedroom',
      style: preferences.style || 'Warm Minimalist',
      brief: preferences.brief || '',
    },
    currentFurniture: currentFurniture.map((f) => ({
      id: f.id,
      catalogItemId: f.catalogItemId,
      supportId: f.supportId,
      elevation: f.elevation,
      name: f.name,
      category: f.category,
      position: {
        x: Number(f.position.x.toFixed(2)),
        z: Number(f.position.z.toFixed(2)),
      },
      rotationY: Number(f.rotationY.toFixed(4)),
      dimensions: f.dimensions,
      color: f.color,
      price: f.price,
    })),
    catalogue: cataloguePayload,
    localPlanner: true,
    question: question?.trim() ? question.trim() : undefined,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 35000);

  try {
    const response = await fetch(`${backendUrl}/api/design/suggest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      let errorMsg = `Server error ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson.error) errorMsg = errJson.error;
      } catch {}
      throw new Error(errorMsg);
    }

    return (await response.json()) as SuggestDesignResponse;
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI review timed out (35s). Please try again.');
    }
    if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
      throw new Error(
        `Unable to reach RoomWise backend at ${backendUrl}. Check that the backend is running and allows this site's origin.`,
      );
    }
    throw err;
  }
}
