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

export type WallTextureType = 'solid' | 'slats' | 'wainscoting' | 'geometric' | 'botanical' | 'brick';
export type FloorMaterialType = 'solid' | 'hardwood' | 'herringbone' | 'tile' | 'terrazzo' | 'marble';

export interface RoomDimensions {
  width: number;   // metres (x-axis)
  length: number;  // metres (z-axis)
  height: number;  // metres (ceiling)
  wallColor?: string;
  wallColors?: Partial<Record<WallOrientation, string>>;
  wallTexture?: WallTextureType;
  floorColor?: string;
  floorMaterial?: FloorMaterialType;
}

export interface FurnitureBoxGeometry {
  /** [bx, by, bz, width, height, depth, materialKey] */
  bx: number;
  by: number;
  bz: number;
  bw: number;
  bh: number;
  bd: number;
  material: 'wood' | 'fabric' | 'accent' | 'trim' | 'leaf' | 'wall' | 'floor' | 'glass' | 'lamp' | 'metal';
  /** Optional per-box hex override (e.g. TV screen, book spines, pillows) */
  color?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: 'bed' | 'seating' | 'storage' | 'table' | 'lighting' | 'decor' | 'kitchen' | 'bath';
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
  supportId?: string;
  elevation?: number;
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

/** Room surface colors assigned by the AI following the 60-30-10 rule. */
export interface AIRoomColors {
  walls?: Partial<Record<WallOrientation, string>>;
  wallTexture?: WallTextureType;
  floor?: string;
  floorMaterial?: FloorMaterialType;
  ceiling?: string;
}

export interface AIProposedDesign {
  styleName: string;
  summary: string;
  palette: PaletteSwatch[];
  furniture: FurnitureInstance[];
  designNotes: string[];
  /** Surface colors (walls, floor) produced by the AI based on the 60-30-10 color rule. */
  roomColors?: AIRoomColors;
}

export interface ValidationReport {
  passed: boolean;
  issues: string[];
  requiresUserReview: boolean;
}

export interface GenerateDesignResponse {
  alternatives?: AIProposedDesign[];
  design: AIProposedDesign;
  validation: ValidationReport;
  meta: {
    model: string;
    generatedAt: string;
    imagesUsed: number;
  };
}

export interface DesignSuggestionItem {
  category: 'layout' | 'orientation' | 'lighting' | 'circulation' | 'color' | 'furniture';
  priority: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface RecommendedAddition {
  catalogItemId: string;
  name: string;
  reason: string;
}

export interface DesignSuggestionReport {
  overallScore: number;
  headline: string;
  strengths: string[];
  suggestions: DesignSuggestionItem[];
  recommendedAdditions: RecommendedAddition[];
}

export interface SuggestDesignResponse {
  report: DesignSuggestionReport;
  geometryIssues: string[];
  meta: {
    model: string;
    generatedAt: string;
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
