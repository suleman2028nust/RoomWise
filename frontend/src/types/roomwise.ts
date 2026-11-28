export type OpeningType = 'door' | 'window' | 'archway';
export type WallOrientation = 'north' | 'south' | 'east' | 'west';

export interface RoomOpening {
  id: string;
  type: OpeningType;
  wall: WallOrientation;
  offsetFromCorner: number; // metres from SW corner
  width: number;            // metres
  height?: number;          // metres (opening height, default varies by type)
}

export interface RoomDimensions {
  width: number;   // metres (x-axis)
  length: number;  // metres (z-axis)
  height: number;  // metres (ceiling)
  wallColor?: string;
  wallColors?: Partial<Record<WallOrientation, string>>;
  floorColor?: string;
}

export interface FurnitureBoxGeometry {
  /** [bx, by, bz, width, height, depth, materialKey] */
  bx: number;
  by: number;
  bz: number;
  bw: number;
  bh: number;
  bd: number;
  material: 'wood' | 'fabric' | 'accent' | 'trim' | 'leaf' | 'wall' | 'floor';
}

export interface CatalogItem {
  id: string;
  name: string;
  category: 'bed' | 'seating' | 'storage' | 'table' | 'lighting' | 'decor';
  dimensions: {
    width: number;
    depth: number;
    height: number;
  };
  modelPath?: string;
  price?: number;
  defaultColor?: string;
  isResizable?: boolean;
  flat?: boolean; // e.g. rugs
  boxes: FurnitureBoxGeometry[];
}

export interface FurnitureInstance {
  id: string;
  catalogItemId: string;
  name: string;
  category: string;
  position: {
    x: number; // metres (centre of footprint)
    z: number;
  };
  rotationY: number; // radians
  dimensions: {
    width: number;
    depth: number;
    height: number;
  };
  modelPath?: string;
  color?: string;
  price?: number;
  isResizable: boolean;
  selected?: boolean;
}

export interface PaletteSwatch {
  name: string;
  hex: string;
}

export interface DesignPreferences {
  roomType: string;
  style: string;
  brief: string;
  budget?: number;
  currency?: string;
  maxFurnitureItems?: number;
}

export interface ImagePayload {
  purpose: 'room-photo' | 'style-reference';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  data: string; // raw base64 without prefix
}

export interface AIProposedDesign {
  styleName: string;
  summary: string;
  palette: PaletteSwatch[];
  furniture: FurnitureInstance[];
  designNotes: string[];
}

export interface ValidationReport {
  passed: boolean;
  issues: string[];
  requiresUserReview: boolean;
}

export interface GenerateDesignResponse {
  design: AIProposedDesign;
  validation: ValidationReport;
  meta: {
    model: string;
    generatedAt: string;
    imagesUsed: number;
  };
}

export interface RoomProject {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  room: RoomDimensions;
  openings: RoomOpening[];
  furniture: FurnitureInstance[];
  preferences: DesignPreferences;
  activePalette: PaletteSwatch[];
  thumbnail?: string;
  isFavorite?: boolean;
}

export interface ActivityItem {
  id: string;
  type: 'project_created' | 'project_saved' | 'ai_generated' | 'furniture_added' | 'style_applied';
  title: string;
  description: string;
  timestamp: string;
  projectId?: string;
  projectName?: string;
}

export interface AppSettings {
  units: 'metric' | 'imperial';
  reducedMotion: boolean;
  gridSnapping: boolean;
  showDimensionLabels: boolean;
  defaultCurrency: string;
  designerName: string;
  designerRole: string;
  bio: string;
}

export interface DesignConcept {
  id: string;
  name: string;
  tagline: string;
  description: string;
  style: string;
  idealFor: string;
  palette: PaletteSwatch[];
  keyMaterials: string[];
  suggestedItems: string[];
  imageUrl: string;
}
