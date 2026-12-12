// ─── Shared domain types ──────────────────────────────────────────────────────
// These mirror the shapes the frontend uses for FurnitureInstance.
// Keep them in sync whenever the frontend store evolves.

export interface Vec2 {
  x: number;
  z: number;
}

export interface FurnitureDimensions {
  width: number;
  depth: number;
  height: number;
}

/** A single colour swatch in a palette. */
export interface PaletteSwatch {
  name: string;
  hex: string;
}

/** One furniture item proposed by the AI, shaped like a RoomWise FurnitureInstance. */
export interface FurnitureInstance {
  supportId?: string;
  elevation?: number;
  /** Server-generated UUID – not the catalogue template ID. */
  id: string;
  /** Must match a template ID supplied in the request catalogue. */
  catalogItemId: string;
  name: string;
  category: string;
  position: Vec2;
  /** Rotation around the Y-axis in radians. */
  rotationY: number;
  dimensions: FurnitureDimensions;
  modelPath?: string;
  color?: string;
  price?: number;
  isResizable: boolean;
}

export type WallTextureType = 'solid' | 'slats' | 'wainscoting' | 'geometric' | 'botanical' | 'brick';
export type FloorMaterialType = 'solid' | 'hardwood' | 'herringbone' | 'tile' | 'terrazzo' | 'marble';

/** Room surface colors assigned by the AI following the 60-30-10 color rule. */
export interface RoomColors {
  walls?: {
    north?: string;
    south?: string;
    east?: string;
    west?: string;
  };
  wallTexture?: WallTextureType;
  floor?: string;
  floorMaterial?: FloorMaterialType;
  ceiling?: string;
}

/** Full design produced by the AI + validated by the backend. */
export interface Design {
  styleName: string;
  summary: string;
  palette: PaletteSwatch[];
  furniture: FurnitureInstance[];
  designNotes: string[];
  /** Surface colors (walls, floor) derived from the 60-30-10 rule applied to the palette. */
  roomColors?: RoomColors;
}

/** Result of the geometry + budget validation step. */
export interface ValidationResult {
  passed: boolean;
  issues: string[];
  requiresUserReview: true;
}

/** Top-level API response. */
export interface GenerateDesignResponse {
  design: Design;
  validation: ValidationResult;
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
