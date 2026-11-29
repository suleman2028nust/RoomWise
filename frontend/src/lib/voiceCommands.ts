import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { ROOM_CATEGORIES } from '@/data/roomPresets';
import { AppSettings, FloorMaterialType, OpeningType, WallOrientation, WallTextureType } from '@/types/roomwise';

export type CatalogItem = (typeof FURNITURE_CATALOG)[number];

export interface ThemePresetDef {
  name: string;
  wallColor: string;
  wallTexture: WallTextureType;
  floorColor: string;
  floorMaterial: FloorMaterialType;
  accentColor: string;
}

export const STUDIO_THEME_PRESETS: ThemePresetDef[] = [
  { name: 'Warm Minimalist', wallColor: '#F4F1EA', wallTexture: 'solid', floorColor: '#D4B48C', floorMaterial: 'hardwood', accentColor: '#A79B8E' },
  { name: 'Modern Contemporary', wallColor: '#E8DFD6', wallTexture: 'wainscoting', floorColor: '#B5A493', floorMaterial: 'marble', accentColor: '#2E4057' },
  { name: 'Natural Scandinavian', wallColor: '#F4F1EA', wallTexture: 'solid', floorColor: '#E3D3C2', floorMaterial: 'hardwood', accentColor: '#9AA08C' },
  { name: 'Japandi', wallColor: '#E7DFD2', wallTexture: 'slats', floorColor: '#C4A882', floorMaterial: 'hardwood', accentColor: '#5D4E37' },
  { name: 'Industrial Loft', wallColor: '#EBE7E0', wallTexture: 'brick', floorColor: '#8C6D53', floorMaterial: 'hardwood', accentColor: '#C28B63' },
  { name: 'Mid-Century Modern', wallColor: '#F1ECE2', wallTexture: 'slats', floorColor: '#6B4A33', floorMaterial: 'hardwood', accentColor: '#2F6F73' },
  { name: 'Dark Luxury', wallColor: '#1F2421', wallTexture: 'wainscoting', floorColor: '#3B2D26', floorMaterial: 'herringbone', accentColor: '#D4AF37' },
  { name: 'Bohemian Organic', wallColor: '#F4F1EA', wallTexture: 'botanical', floorColor: '#D2B48C', floorMaterial: 'terrazzo', accentColor: '#C28B63' },
];

export const VOICE_COLOR_MAP: Record<string, string> = {
  white: '#F7F5F0',
  'off white': '#F4F1EA',
  cream: '#F2EAD3',
  ivory: '#FFFFF0',
  beige: '#E5D8C5',
  sand: '#DEC8A8',
  tan: '#D2B48C',
  taupe: '#A79B8E',
  'light grey': '#D3D3D3',
  'light gray': '#D3D3D3',
  grey: '#8E8E8E',
  gray: '#8E8E8E',
  'dark grey': '#4A4A4A',
  'dark gray': '#4A4A4A',
  charcoal: '#2E2E2E',
  black: '#1A1A1A',
  brown: '#7A5438',
  walnut: '#5C4033',
  oak: '#C4A484',
  espresso: '#3B2D26',
  terracotta: '#B5744C',
  rust: '#9E472A',
  coral: '#D97B66',
  red: '#A63A3A',
  burgundy: '#6B2D39',
  pink: '#E0A8B0',
  blush: '#E8C5C5',
  olive: '#596034',
  sage: '#9AA08C',
  green: '#4E6E58',
  'forest green': '#2D4A37',
  emerald: '#2E6F5E',
  mint: '#A8CBB7',
  blue: '#4A6FA5',
  navy: '#2E4057',
  'sky blue': '#8BB3D9',
  slate: '#5A6978',
  teal: '#2F6F73',
  yellow: '#D9B44A',
  gold: '#D4AF37',
  mustard: '#C6922C',
  ochre: '#C28B63',
  orange: '#D07A3E',
  purple: '#6B5B95',
  lavender: '#B8A9C9',
  plum: '#5C3A52',
};

export type StudioVoiceCommand =
  | { type: 'STOP_LISTENING' }
  | { type: 'NAVIGATE'; path: '/' | '/projects' | '/settings' | '/help'; label: string }
  | { type: 'SCROLL'; direction: 'up' | 'down' | 'top' | 'bottom' }
  | { type: 'LOGOUT' }
  | { type: 'OPEN_STUDIO'; projectQuery?: string }
  | { type: 'CLOSE_STUDIO' }
  | { type: 'OPEN_PROJECT'; query: string }
  | { type: 'VIEW_PROJECT_DETAILS'; query: string }
  | { type: 'DUPLICATE_PROJECT'; query: string }
  | { type: 'DELETE_PROJECT'; query: string }
  | { type: 'RENAME_PROJECT'; query: string; newName: string }
  | { type: 'TOGGLE_FAVORITE'; query: string }
  | { type: 'EXPORT_PROJECT'; query: string }
  | { type: 'CREATE_ROOM'; roomType: string; name?: string }
  | { type: 'OPEN_CREATE_MODAL' }
  | { type: 'FILTER_PROJECTS'; roomType: string }
  | { type: 'SEARCH_PROJECTS'; query: string }
  | { type: 'CLEAR_SEARCH' }
  | { type: 'SET_PROJECTS_VIEW'; viewMode: 'grid' | 'list' }
  | { type: 'EXPORT_BACKUP' }
  | { type: 'CLEAR_WORKSPACE' }
  | { type: 'SETTINGS_TAB'; tab: 'profile' | 'preferences' | 'data' }
  | { type: 'SET_DESIGNER_NAME'; name: string }
  | { type: 'UPDATE_SETTINGS'; partial: Partial<AppSettings>; label: string }
  | { type: 'SET_VIEW'; view: '2d' | '3d' }
  | { type: 'SET_TAB'; tab: 'ai' | 'catalog' | 'room' }
  | { type: 'FILTER_CATALOG'; category: string }
  | { type: 'SEARCH_CATALOG'; query: string }
  | { type: 'SELECT_FURNITURE'; query: string }
  | { type: 'DESELECT_FURNITURE' }
  | { type: 'SELECT_NEXT_FURNITURE' }
  | { type: 'MOVE_SELECTED'; mode: 'nudge' | 'wall' | 'corner'; direction?: 'left' | 'right' | 'up' | 'down'; wall?: WallOrientation; corner?: 'nw' | 'ne' | 'sw' | 'se'; distance?: number }
  | { type: 'ROTATE_SELECTED'; degrees?: number }
  | { type: 'DELETE_SELECTED' }
  | { type: 'DUPLICATE_SELECTED' }
  | { type: 'CENTER_SELECTED' }
  | { type: 'RESIZE_SELECTED'; delta: number }
  | { type: 'SET_FURNITURE_COLOR'; colorHex?: string; colorName?: string; targetQuery?: string }
  | { type: 'SET_WALL_COLOR'; colorHex?: string; colorName?: string; wall?: WallOrientation }
  | { type: 'SET_FLOOR_COLOR'; colorHex?: string; colorName?: string }
  | { type: 'SET_WALL_TEXTURE'; texture: WallTextureType }
  | { type: 'SET_FLOOR_MATERIAL'; material: FloorMaterialType }
  | { type: 'SET_ROOM_SIZE'; width?: number; length?: number; height?: number }
  | { type: 'ADD_FURNITURE'; item: CatalogItem }
  | { type: 'ADD_OPENING'; openingType: OpeningType; wall?: WallOrientation }
  | { type: 'REMOVE_OPENING'; openingType?: OpeningType }
  | { type: 'APPLY_THEME'; theme?: ThemePresetDef }
  | { type: 'SAVE_PROJECT' }
  | { type: 'SAVE_AS_NEW_PROJECT' }
  | { type: 'RESET_ROOM' }
  | { type: 'AI_ACTION'; action: 'generate' | 'suggest' | 'apply' | 'discard' | 'mode_generate' | 'mode_suggest' | 'mode_enhance' | 'mode_replace' | 'read' | 'stop_read' }
  | { type: 'SET_AI_BRIEF'; brief: string }
  | { type: 'SET_AI_BUDGET'; budget: number }
  | { type: 'UNDO' }
  | { type: 'UNKNOWN'; raw: string };

/** Strip punctuation & normalize whitespace from Web Speech API output. */
function normalizeSpeech(raw: string): string {
  return raw
    .replace(/[.,!?;:'"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findProjectByQuery<T extends { id: string; name: string; preferences: { roomType: string } }>(
  query: string,
  projects: T[],
  activeProjectId?: string,
): T | null {
  const q = normalizeSpeech(query).toLowerCase();
  if (
    activeProjectId &&
    /^(this|current|active)\s+(project|room|design|interior)$/.test(q)
  ) {
    const active = projects.find((p) => p.id === activeProjectId);
    if (active) return active;
  }
  const exact = projects.find((p) => p.name.toLowerCase() === q);
  if (exact) return exact;
  const contains = projects.find(
    (p) => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()),
  );
  if (contains) return contains;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const p of projects) {
    const haystack = `${p.name} ${p.preferences.roomType}`.toLowerCase();
    const score = tokens.reduce((n, t) => n + (haystack.includes(t) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore > 0 ? best : null;
}

const CATALOG_SYNONYMS: Record<string, string> = {
  chair: 'armchair-01',
  armchair: 'armchair-01',
  couch: 'sofa-3seat-01',
  settee: 'sofa-3seat-01',
  sofa: 'sofa-3seat-01',
  sectional: 'sofa-lshape-01',
  curtain: 'curtain-linen-01',
  curtains: 'curtain-linen-01',
  drape: 'curtain-velvet-01',
  drapes: 'curtain-velvet-01',
  tv: 'tv-console-01',
  television: 'tv-console-01',
  fridge: 'kitchen-fridge-01',
  refrigerator: 'kitchen-fridge-01',
  stove: 'kitchen-stove-01',
  oven: 'kitchen-stove-01',
  cooktop: 'kitchen-stove-01',
  sink: 'kitchen-counter-01',
  counter: 'kitchen-counter-01',
  island: 'kitchen-island-01',
  pantry: 'kitchen-pantry-01',
  stool: 'bar-stool-01',
  stools: 'bar-stool-01',
  tub: 'bath-tub-01',
  bathtub: 'bath-tub-01',
  shower: 'bath-shower-01',
  toilet: 'bath-toilet-01',
  vanity: 'bath-vanity-01',
  bed: 'bed-queen-01',
  lamp: 'floor-lamp-01',
  plant: 'plant-monstera-01',
  plants: 'plant-monstera-01',
  rug: 'rug-rect-01',
  carpet: 'rug-rect-01',
  mirror: 'mirror-floor-01',
  desk: 'desk-study-01',
  bookshelf: 'bookshelf-tall-01',
  bookcase: 'bookshelf-tall-01',
  shelf: 'bookshelf-tall-01',
  nightstand: 'nightstand-01',
  wardrobe: 'wardrobe-3door-01',
  closet: 'wardrobe-3door-01',
  dresser: 'dresser-01',
  bench: 'bench-end-01',
  ottoman: 'ottoman-01',
  sideboard: 'sideboard-01',
  buffet: 'sideboard-01',
  chaise: 'chaise-lounge-01',
  credenza: 'credenza-mcm-01',
  console: 'console-entry-01',
  vase: 'sculptural-plinth-01',
  plinth: 'sculptural-plinth-01',
  table: 'coffee-table-01',
};

function findCatalogMatch(query: string): CatalogItem | null {
  const clean = normalizeSpeech(query)
    .toLowerCase()
    .replace(/\b(a|an|the|some|please|to|my|room|new|one)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;

  // 1. Direct name or id substring match
  const exact = FURNITURE_CATALOG.find(
    (c) => c.name.toLowerCase().includes(clean) || c.id.toLowerCase().includes(clean),
  );
  if (exact) return exact;

  // 2. Direct synonym match on full phrase or last word
  if (CATALOG_SYNONYMS[clean]) {
    const bySyn = FURNITURE_CATALOG.find((c) => c.id === CATALOG_SYNONYMS[clean]);
    if (bySyn) return bySyn;
  }

  // 3. Tokenize + stem simple plurals (curtains -> curtain, chairs -> chair)
  const rawTokens = clean.split(' ').filter((t) => t.length >= 2);
  const tokens = rawTokens.map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t));

  let best: CatalogItem | null = null;
  let bestScore = 0;

  for (const item of FURNITURE_CATALOG) {
    const haystack = `${item.name} ${item.category} ${item.id}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  if (best && bestScore > 0) return best;

  // 4. Fallback to synonym for any token
  for (const token of [...rawTokens, ...tokens]) {
    if (CATALOG_SYNONYMS[token]) {
      const bySyn = FURNITURE_CATALOG.find((c) => c.id === CATALOG_SYNONYMS[token]);
      if (bySyn) return bySyn;
    }
  }

  return null;
}

function matchColor(text: string): { hex: string; name: string } | null {
  const lower = normalizeSpeech(text).toLowerCase();
  // Sort longest color names first so "dark grey" / "forest green" match before "grey" / "green"
  const entries = Object.entries(VOICE_COLOR_MAP).sort((a, b) => b[0].length - a[0].length);
  for (const [name, hex] of entries) {
    const re = new RegExp(`\\b${name.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(lower)) {
      return { hex, name };
    }
  }
  return null;
}

function matchWallOrientation(text: string): WallOrientation | undefined {
  const lower = text.toLowerCase();
  if (/\b(north|back|top)\b/.test(lower)) return 'north';
  if (/\b(south|front|bottom)\b/.test(lower)) return 'south';
  if (/\b(west|left)\b/.test(lower)) return 'west';
  if (/\b(east|right)\b/.test(lower)) return 'east';
  return undefined;
}

function matchRoomCategory(text: string): string | null {
  const lower = text.toLowerCase();
  for (const cat of ROOM_CATEGORIES) {
    const catLower = cat.toLowerCase();
    if (lower.includes(catLower)) return cat;
    const singular = catLower.replace(/ room$/, '').trim();
    if (singular && lower.includes(singular)) return cat;
  }
  if (lower.includes('office') || lower.includes('study')) return 'Study / Home Office';
  if (lower.includes('foyer') || lower.includes('entry')) return 'Entryway / Foyer';
  if (lower.includes('lounge')) return 'Living room';
  return null;
}

function matchThemePreset(text: string): ThemePresetDef | null {
  const lower = text.toLowerCase();
  for (const t of STUDIO_THEME_PRESETS) {
    if (lower.includes(t.name.toLowerCase())) return t;
  }
  if (/\bminimalist\b/.test(lower)) return STUDIO_THEME_PRESETS[0];
  if (/\b(modern|contemporary)\b/.test(lower) && !/\bmid\b/.test(lower)) return STUDIO_THEME_PRESETS[1];
  if (/\b(scandinavian|scandi)\b/.test(lower)) return STUDIO_THEME_PRESETS[2];
  if (/\bjapandi\b/.test(lower)) return STUDIO_THEME_PRESETS[3];
  if (/\b(industrial|loft)\b/.test(lower)) return STUDIO_THEME_PRESETS[4];
  if (/\b(mid[\s-]?century|mcm)\b/.test(lower)) return STUDIO_THEME_PRESETS[5];
  if (/\b(dark|luxury)\b/.test(lower)) return STUDIO_THEME_PRESETS[6];
  if (/\b(bohemian|boho|organic)\b/.test(lower)) return STUDIO_THEME_PRESETS[7];
  return null;
}

export function parseStudioVoiceCommand(rawText: string): StudioVoiceCommand {
  const cleaned = normalizeSpeech(rawText);
  const text = cleaned.toLowerCase();

  if (!text) return { type: 'UNKNOWN', raw: rawText };

  // 0. Stop listening / Scroll / Auth
  if (/\b(stop listening|turn off voice|turn off mic|disable voice|mic off|stop voice)\b/.test(text)) {
    return { type: 'STOP_LISTENING' };
  }
  if (/\b(log ?out|sign ?out)\b/.test(text)) {
    return { type: 'LOGOUT' };
  }
  if (/\bscroll\b/.test(text)) {
    if (/\btop\b/.test(text)) return { type: 'SCROLL', direction: 'top' };
    if (/\bbottom\b/.test(text)) return { type: 'SCROLL', direction: 'bottom' };
    if (/\bup\b/.test(text)) return { type: 'SCROLL', direction: 'up' };
    return { type: 'SCROLL', direction: 'down' };
  }

  // 1. Preferences, Units & Currency (global)
  if (/\b(imperial|feet|foot)\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { units: 'imperial' }, label: 'Switched units to Imperial (ft)' };
  }
  if (/\b(metric|metres|meters)\b/.test(text) && !/\b(move|shift|by)\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { units: 'metric' }, label: 'Switched units to Metric (m)' };
  }
  if (/\b(usd|dollars?)\b/.test(text) && !/\bbudget\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { defaultCurrency: 'USD' }, label: 'Switched currency to USD ($)' };
  }
  if (/\b(pkr|rupees?)\b/.test(text) && !/\bbudget\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { defaultCurrency: 'PKR' }, label: 'Switched currency to PKR (Rs)' };
  }
  if (/\b(eur|euros?)\b/.test(text) && !/\bbudget\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { defaultCurrency: 'EUR' }, label: 'Switched currency to EUR (€)' };
  }
  if (/\b(gbp|pounds?)\b/.test(text) && !/\bbudget\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { defaultCurrency: 'GBP' }, label: 'Switched currency to GBP (£)' };
  }
  if (/\b(enable|turn on|show)\b.*\b(grid snap|snapping)\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { gridSnapping: true }, label: 'Enabled grid snapping' };
  }
  if (/\b(disable|turn off|hide)\b.*\b(grid snap|snapping)\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { gridSnapping: false }, label: 'Disabled grid snapping' };
  }
  if (/\b(show|enable|turn on)\b.*\b(dimension|measurement)s?\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { showDimensionLabels: true }, label: 'Showing wall measurements' };
  }
  if (/\b(hide|disable|turn off)\b.*\b(dimension|measurement)s?\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { showDimensionLabels: false }, label: 'Hiding wall measurements' };
  }
  if (/\b(enable|turn on)\b.*\breduced motion\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { reducedMotion: true }, label: 'Enabled reduced motion' };
  }
  if (/\b(disable|turn off)\b.*\breduced motion\b/.test(text)) {
    return { type: 'UPDATE_SETTINGS', partial: { reducedMotion: false }, label: 'Disabled reduced motion' };
  }

  // 2. Settings Tabs, Designer Name, Clear Workspace, Reset Room, Save As New
  if (/\b(clear all data|reset workspace|reset local data|wipe data)\b/.test(text)) {
    return { type: 'CLEAR_WORKSPACE' };
  }
  if (/\b(reset room|clear room|clear all furniture|remove all furniture|empty room)\b/.test(text)) {
    return { type: 'RESET_ROOM' };
  }
  if (/\bsave as new\b/.test(text)) {
    return { type: 'SAVE_AS_NEW_PROJECT' };
  }
  if (/\b(profile tab|open profile|show profile)\b/.test(text)) {
    return { type: 'SETTINGS_TAB', tab: 'profile' };
  }
  if (/\b(preferences? tab|units? tab|open preferences|show preferences)\b/.test(text)) {
    return { type: 'SETTINGS_TAB', tab: 'preferences' };
  }
  if (/\b(storage tab|backup tab|data tab|open storage|open backup)\b/.test(text)) {
    return { type: 'SETTINGS_TAB', tab: 'data' };
  }
  const nameSetMatch = cleaned.match(/\b(?:set|change)\s+(?:my|designer)\s+name\s+(?:to\s+)?(.+)$/i);
  if (nameSetMatch?.[1]) {
    return { type: 'SET_DESIGNER_NAME', name: nameSetMatch[1].trim() };
  }

  // 2b. AI Designer Actions
  if (/\b(generate|create)\s+(?:ai\s+)?(?:design|layout)\b/.test(text) || /\bdesign this room\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'generate' };
  }
  if (/\b(suggest|suggestions|analyze|analyse|review)\s+(?:room|layout|improvements?)?\b/.test(text) || /\bget suggestions\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'suggest' };
  }
  if (/\b(apply|accept)\s+(?:ai\s+)?(?:design|proposal|layout)\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'apply' };
  }
  if (/\b(discard|reject)\s+(?:ai\s+)?(?:design|proposal|layout)\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'discard' };
  }
  if (/\bswitch\s+(?:to\s+)?suggest\s*(?:mode)?\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'mode_suggest' };
  }
  if (/\bswitch\s+(?:to\s+)?generate\s*(?:mode)?\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'mode_generate' };
  }
  if (/\benhance\s+(?:mode|existing)\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'mode_enhance' };
  }
  if (/\breplace\s+(?:mode|layout)\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'mode_replace' };
  }
  if (/\b(read|speak)\s+(?:proposal|suggestions?|design|aloud)\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'read' };
  }
  if (/\bstop\s+reading\b/.test(text)) {
    return { type: 'AI_ACTION', action: 'stop_read' };
  }
  const briefMatch = cleaned.match(/\b(?:set\s+brief\s+to|design\s+brief)\s+(.+)$/i);
  if (briefMatch?.[1]) {
    return { type: 'SET_AI_BRIEF', brief: briefMatch[1].trim() };
  }
  const budgetMatch = text.match(/\bbudget\s+(?:to\s+|of\s+)?(\d+(?:\.\d+)?)\b/);
  if (budgetMatch?.[1]) {
    return { type: 'SET_AI_BUDGET', budget: Number(budgetMatch[1]) };
  }

  // 2c. Close / Open Studio
  if (/\b(close|exit|leave)\b.*\bstudio\b/.test(text)) {
    return { type: 'CLOSE_STUDIO' };
  }
  if (/\bopen\b.*\bstudio\b/.test(text)) {
    const match = text.match(/\bopen\s+(.+?)\s+in\s+studio\b/);
    return { type: 'OPEN_STUDIO', projectQuery: match?.[1]?.trim() };
  }

  // 3. Create new room project or open create modal
  if (/\bopen\s+(?:create|new\s+room)\s+modal\b/.test(text)) {
    return { type: 'OPEN_CREATE_MODAL' };
  }

  // 3. Create new room project
  if (/\b(create|new|make|start)\b/.test(text)) {
    const cat = matchRoomCategory(text);
    if (cat || /\b(room|project|interior|design)\b/.test(text)) {
      const namedMatch = cleaned.match(/\b(?:named|called)\s+(.+)$/i);
      return {
        type: 'CREATE_ROOM',
        roomType: cat ?? 'Living room',
        name: namedMatch?.[1]?.trim(),
      };
    }
  }

  // 4. Wall texture & floor material
  if (/\b(wall|walls)\b/.test(text) && /\b(slat|slats|wainscoting|paneling|panelling|geometric|botanical|floral|brick|solid|plain|texture|finish)\b/.test(text)) {
    if (/\bslats?\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'slats' };
    if (/\b(wainscoting|paneling|panelling)\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'wainscoting' };
    if (/\bgeometric\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'geometric' };
    if (/\b(botanical|floral)\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'botanical' };
    if (/\bbrick\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'brick' };
    if (/\b(solid|plain)\b/.test(text)) return { type: 'SET_WALL_TEXTURE', texture: 'solid' };
  }

  if (/\b(floor|flooring)\b/.test(text) && /\b(hardwood|wood|herringbone|parquet|tile|tiles|terrazzo|marble|solid|matte|material)\b/.test(text)) {
    if (/\bherringbone|parquet\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'herringbone' };
    if (/\b(hardwood|wood)\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'hardwood' };
    if (/\btiles?\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'tile' };
    if (/\bterrazzo\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'terrazzo' };
    if (/\bmarble\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'marble' };
    if (/\b(solid|matte)\b/.test(text)) return { type: 'SET_FLOOR_MATERIAL', material: 'solid' };
  }

  // 5. Wall color / Floor color / Furniture color (with optional color cycling if no color named)
  const color = matchColor(text);
  if (/\bwalls?\b/.test(text) && (color || /\b(color|colour|paint)\b/.test(text))) {
    return {
      type: 'SET_WALL_COLOR',
      colorHex: color?.hex,
      colorName: color?.name,
      wall: matchWallOrientation(text),
    };
  }
  if (/\b(floor|flooring)\b/.test(text) && (color || /\b(color|colour|paint)\b/.test(text))) {
    return {
      type: 'SET_FLOOR_COLOR',
      colorHex: color?.hex,
      colorName: color?.name,
    };
  }
  if (
    (/\b(color|colour|paint|tint)\b/.test(text) || (/\b(make|change|set)\b/.test(text) && color)) &&
    !/\bwalls?\b|\bfloor\b|\btheme\b|\bstyle\b/.test(text)
  ) {
    // Check if user named a specific furniture piece in the room, or "it"/"furniture"/"selected"
    const targetMatch = text.match(/(?:of|the)\s+([a-z\s]+?)\s+(?:to|into)\b/);
    const rawTarget = targetMatch?.[1]?.replace(/\b(color|colour|furniture|selected|item)\b/g, '').trim();
    return {
      type: 'SET_FURNITURE_COLOR',
      colorHex: color?.hex,
      colorName: color?.name,
      targetQuery: rawTarget || undefined,
    };
  }

  // 6. Theme switching (specific theme OR "change theme" / "next theme" / "any other theme")
  const matchedTheme = matchThemePreset(text);
  if (matchedTheme && /\b(apply|theme|style|switch|change|make|set|use)\b/.test(text)) {
    return { type: 'APPLY_THEME', theme: matchedTheme };
  }
  if (/\b(change|switch|next|another|different|other|cycle|random)\b.*\b(theme|style)\b/.test(text) || /\btheme\b.*\b(another|different|other)\b/.test(text)) {
    return { type: 'APPLY_THEME', theme: undefined };
  }

  // 7. Move / Snap selected furniture ("move to the left wall", "move to top left corner", "move right")
  if (/\b(move|shift|nudge|slide|push|drag|put|snap)\b/.test(text)) {
    if (/\bcorner\b/.test(text)) {
      const isNorth = /\b(north|top|back)\b/.test(text);
      const isWest = /\b(west|left)\b/.test(text);
      const isEast = /\b(east|right)\b/.test(text);
      const corner: 'nw' | 'ne' | 'sw' | 'se' = isNorth
        ? (isEast ? 'ne' : 'nw')
        : (isEast ? 'se' : isWest ? 'sw' : 'nw');
      return { type: 'MOVE_SELECTED', mode: 'corner', corner };
    }
    const wall = matchWallOrientation(text);
    const hasWallWord = /\bwall\b/.test(text);
    if (hasWallWord && wall) {
      return { type: 'MOVE_SELECTED', mode: 'wall', wall };
    }
    const distMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres)?\b/);
    const distance = distMatch?.[1] ? Number(distMatch[1]) : undefined;
    if (/\b(left|west)\b/.test(text)) return { type: 'MOVE_SELECTED', mode: 'nudge', direction: 'left', distance };
    if (/\b(right|east)\b/.test(text)) return { type: 'MOVE_SELECTED', mode: 'nudge', direction: 'right', distance };
    if (/\b(up|north|back|backward|forward)\b/.test(text)) return { type: 'MOVE_SELECTED', mode: 'nudge', direction: 'up', distance };
    if (/\b(down|south|front)\b/.test(text)) return { type: 'MOVE_SELECTED', mode: 'nudge', direction: 'down', distance };
  }

  // 8. Resize furniture ("make rug bigger / smaller")
  if (/\b(bigger|larger|increase|expand|scale up)\b/.test(text)) {
    return { type: 'RESIZE_SELECTED', delta: 0.25 };
  }
  if (/\b(smaller|shrink|decrease|scale down)\b/.test(text)) {
    return { type: 'RESIZE_SELECTED', delta: -0.25 };
  }

  // 9. Select / Deselect furniture
  if (/\b(deselect|unselect|clear selection)\b/.test(text)) {
    return { type: 'DESELECT_FURNITURE' };
  }
  if (/\b(select next|next item|next furniture)\b/.test(text)) {
    return { type: 'SELECT_NEXT_FURNITURE' };
  }
  const selectMatch = cleaned.match(/\b(?:select|pick|choose)\s+(?:the\s+)?(.+)$/i);
  if (selectMatch?.[1]) {
    return { type: 'SELECT_FURNITURE', query: selectMatch[1].trim() };
  }

  // 10. Room dimensions ("make room 6 by 5", "set width to 7", "set length to 8", "set height to 3")
  const roomByMatch = text.match(/\broom\b.*\b(\d+(?:\.\d+)?)\s*(?:by|x)\s*(\d+(?:\.\d+)?)\b/);
  if (roomByMatch) {
    return { type: 'SET_ROOM_SIZE', width: Number(roomByMatch[1]), length: Number(roomByMatch[2]) };
  }
  const widthMatch = text.match(/\b(?:room\s+)?width\s+(?:to\s+|of\s+)?(\d+(?:\.\d+)?)\b/);
  if (widthMatch?.[1]) return { type: 'SET_ROOM_SIZE', width: Number(widthMatch[1]) };
  const lengthMatch = text.match(/\b(?:room\s+)?length\s+(?:to\s+|of\s+)?(\d+(?:\.\d+)?)\b/);
  if (lengthMatch?.[1]) return { type: 'SET_ROOM_SIZE', length: Number(lengthMatch[1]) };
  const heightMatch = text.match(/\b(?:room\s+|ceiling\s+)?height\s+(?:to\s+|of\s+)?(\d+(?:\.\d+)?)\b/);
  if (heightMatch?.[1]) return { type: 'SET_ROOM_SIZE', height: Number(heightMatch[1]) };

  // 10b. Catalog filter & search
  const catSearchMatch = cleaned.match(/\bsearch\s+catalog\s+(?:for\s+)?(.+)$/i);
  if (catSearchMatch?.[1]) {
    return { type: 'SEARCH_CATALOG', query: catSearchMatch[1].trim() };
  }
  if (/\bcatalog\b/.test(text) && /\b(all|bed|seating|storage|table|kitchen|bath|lighting|decor)\b/.test(text)) {
    const catMatch = text.match(/\b(all|bed|seating|storage|table|kitchen|bath|lighting|decor)\b/);
    if (catMatch?.[1]) return { type: 'FILTER_CATALOG', category: catMatch[1] };
  }

  // 10c. Clear search / Favorites filter / Project details
  if (/\bclear\s+search\b/.test(text)) {
    return { type: 'CLEAR_SEARCH' };
  }
  const detailsMatch = cleaned.match(/\b(?:view\s+details\s+(?:of|for)|inspect|project\s+details\s+(?:of|for))\s+(?:the\s+)?(.+)$/i);
  if (detailsMatch?.[1]) {
    return { type: 'VIEW_PROJECT_DETAILS', query: detailsMatch[1].trim() };
  }

  // 10d. Remove openings ("remove door", "remove window", "clear openings")
  if (/\b(remove|delete|clear)\b.*\b(openings?|doors?|windows?|archways?)\b/.test(text)) {
    if (/\bwindow\b/.test(text)) return { type: 'REMOVE_OPENING', openingType: 'window' };
    if (/\bdoor\b/.test(text)) return { type: 'REMOVE_OPENING', openingType: 'door' };
    if (/\barchway\b/.test(text)) return { type: 'REMOVE_OPENING', openingType: 'archway' };
    return { type: 'REMOVE_OPENING' };
  }

  // 11. Rename project
  const renameMatch = cleaned.match(/\b(?:rename|change\s+name\s+of)\s+(?:the\s+)?(.+?)\s+to\s+(.+)$/i);
  if (renameMatch?.[1] && renameMatch?.[2]) {
    return { type: 'RENAME_PROJECT', query: renameMatch[1].trim(), newName: renameMatch[2].trim() };
  }

  // 12. Duplicate selected item vs duplicate project
  if (/\b(duplicate|clone|copy)\s+(?:it|this|that|selected|item|furniture)\b/i.test(text)) {
    return { type: 'DUPLICATE_SELECTED' };
  }
  const dupMatch = cleaned.match(/\b(?:duplicate|copy)\s+(?:the\s+)?(.+)$/i);
  if (dupMatch?.[1]) {
    return { type: 'DUPLICATE_PROJECT', query: dupMatch[1].trim() };
  }

  // 13. Favorite / Unfavorite project
  const favSimple = cleaned.match(/\b(?:favou?rite|unfavou?rite)\s+(?:the\s+)?(.+)$/i);
  if (favSimple?.[1]) {
    return { type: 'TOGGLE_FAVORITE', query: favSimple[1].trim() };
  }
  const markFav = cleaned.match(/\bmark\s+(?:the\s+)?(.+?)\s+as\s+(?:a\s+)?favou?rite$/i);
  if (markFav?.[1]) {
    return { type: 'TOGGLE_FAVORITE', query: markFav[1].trim() };
  }

  // 14. Export specific project vs all backup
  const exportProjMatch = cleaned.match(/\b(?:export|download)\s+(?:the\s+)?(.+)$/i);
  if (exportProjMatch?.[1]) {
    const q = exportProjMatch[1].trim().toLowerCase();
    if (!/\b(backup|all|json|projects?)\b/.test(q)) {
      return { type: 'EXPORT_PROJECT', query: exportProjMatch[1].trim() };
    }
  }

  // 15. Filter / Search / View / Export backup on Projects
  if (/\b(list view|show as list)\b/.test(text)) {
    return { type: 'SET_PROJECTS_VIEW', viewMode: 'list' };
  }
  if (/\b(grid view|show as grid)\b/.test(text)) {
    return { type: 'SET_PROJECTS_VIEW', viewMode: 'grid' };
  }
  if (/\b(export|download)\b.*\b(backup|json|projects?)\b/.test(text)) {
    return { type: 'EXPORT_BACKUP' };
  }
  if (/\b(show all|all rooms|all projects|clear filter)\b/.test(text)) {
    return { type: 'FILTER_PROJECTS', roomType: 'All' };
  }
  if (/\b(filter|show)\b/.test(text)) {
    const cat = matchRoomCategory(text);
    if (cat) return { type: 'FILTER_PROJECTS', roomType: cat };
  }
  const searchMatch = cleaned.match(/\b(?:search|find)\s+(?:for\s+)?(.+)$/i);
  if (searchMatch?.[1]) {
    return { type: 'SEARCH_PROJECTS', query: searchMatch[1].trim() };
  }

  // 16. Delete project by name (exclude generic studio-selection words)
  const delProjMatch = cleaned.match(/\b(?:delete|remove)\s+(?:the\s+|project\s+)?(.{2,})$/i);
  if (delProjMatch?.[1]) {
    const q = delProjMatch[1].trim().toLowerCase();
    if (!/^(it|this|that|selected|item|furniture|object)$/.test(q)) {
      return { type: 'DELETE_PROJECT', query: delProjMatch[1].trim() };
    }
  }

  // 17. Open project by name
  const PAGE_KW = ['projects', 'settings', 'profile', 'preferences', 'help', 'home', 'page', 'studio'];
  const openProjMatch = cleaned.match(/\b(?:open|launch|load)\s+(?:the\s+)?(.+?)(?:\s+(?:in\s+studio|project))?$/i);
  if (openProjMatch?.[1]) {
    const q = openProjMatch[1].trim().toLowerCase();
    if (!PAGE_KW.some((kw) => q === kw || q.startsWith(kw + ' '))) {
      return { type: 'OPEN_PROJECT', query: openProjMatch[1].trim() };
    }
  }

  // 18. Global Page Navigation
  if (/\b(go to|open|show)\b.*\bprojects?\b/.test(text)) {
    return { type: 'NAVIGATE', path: '/projects', label: 'Projects' };
  }
  if (/\b(go to|open|show)\b.*\b(settings?|profile|preferences?)\b/.test(text)) {
    return { type: 'NAVIGATE', path: '/settings', label: 'Settings & Profile' };
  }
  if (/\b(go to|open|show)\b.*\bhelp\b/.test(text)) {
    return { type: 'NAVIGATE', path: '/help', label: 'Help' };
  }
  if (/\b(go home|home page|landing page)\b/.test(text)) {
    return { type: 'NAVIGATE', path: '/', label: 'Home' };
  }

  // 19. View switching
  if (/\b(2d|two d|floor ?plan|top view)\b/.test(text)) {
    return { type: 'SET_VIEW', view: '2d' };
  }
  if (/\b(3d|three d|isometric)\b/.test(text)) {
    return { type: 'SET_VIEW', view: '3d' };
  }

  // 20. Tab navigation
  if (/\b(open |show |go to )?(catalog|catalogue|furniture list)\b/.test(text)) {
    return { type: 'SET_TAB', tab: 'catalog' };
  }
  if (/\b(open |show |go to )?(room specs|room settings|dimensions|themes?)\b/.test(text) && !/\bapply|change|switch\b/.test(text)) {
    return { type: 'SET_TAB', tab: 'room' };
  }
  if (/\b(open |show |go to )?(ai designer|ai tab|assistant)\b/.test(text)) {
    return { type: 'SET_TAB', tab: 'ai' };
  }

  // 21. Selected item actions
  if (/\b(rotate|turn|spin)\b/.test(text)) {
    const degMatch = text.match(/\b(\d+)\s*(?:deg|degree|degrees)?\b/);
    let degrees = degMatch?.[1] ? Number(degMatch[1]) : 45;
    if (/\b(around|180)\b/.test(text)) degrees = 180;
    else if (/\bleft|counter\b/.test(text)) degrees = -degrees;
    return { type: 'ROTATE_SELECTED', degrees };
  }
  if (/\b(delete|remove)\b/.test(text)) {
    return { type: 'DELETE_SELECTED' };
  }
  if (/\b(center|centre)\b/.test(text)) {
    return { type: 'CENTER_SELECTED' };
  }

  // 22. Save & Undo
  if (/\bsave\b/.test(text)) {
    return { type: 'SAVE_PROJECT' };
  }
  if (/\bundo\b/.test(text)) {
    return { type: 'UNDO' };
  }

  // 23. Add openings
  if (/\b(add|place|put|insert)\b.*\bwindow\b/.test(text)) {
    return { type: 'ADD_OPENING', openingType: 'window', wall: matchWallOrientation(text) };
  }
  if (/\b(add|place|put|insert)\b.*\bdoor\b/.test(text)) {
    return { type: 'ADD_OPENING', openingType: 'door', wall: matchWallOrientation(text) };
  }
  if (/\b(add|place|put|insert)\b.*\barchway\b/.test(text)) {
    return { type: 'ADD_OPENING', openingType: 'archway', wall: matchWallOrientation(text) };
  }

  // 24. Add furniture (handles "add a chair", "add the curtains", "place a sofa", etc.)
  const addMatch = text.match(/\b(?:add|place|put|insert)\s+(.+)/);
  if (addMatch?.[1]) {
    const matched = findCatalogMatch(addMatch[1]);
    if (matched) return { type: 'ADD_FURNITURE', item: matched };
  }

  return { type: 'UNKNOWN', raw: rawText };
}
