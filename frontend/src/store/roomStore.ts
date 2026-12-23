import { create } from 'zustand';
import {
  RoomDimensions,
  RoomOpening,
  FurnitureInstance,
  DesignPreferences,
  ImagePayload,
  AIProposedDesign,
  ValidationReport,
  PaletteSwatch,
  RoomProject,
  ActivityItem,
  AppSettings,
  DesignConcept,
  DesignSuggestionReport,
} from '@/types/roomwise';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { findSpace, hasOverlap, placementError, separateFurniture } from '@/lib/placement';
import { generateAIDesign, suggestAIDesign, checkBackendHealth } from '@/lib/roomwiseApi';

function fitOpeningToWall(opening: RoomOpening, room: RoomDimensions): RoomOpening {
  const length = opening.wall === 'north' || opening.wall === 'south' ? room.width : room.length;
  const width = Math.min(opening.width, length);
  return { ...opening, width, offsetFromCorner: Math.max(0, Math.min(opening.offsetFromCorner, length - width)) };
}

export interface RoomState {
  placementMessage: string | null;
  separateItems: () => void;
  // Studio UI state
  isStudioOpen: boolean;
  hasInitialized: boolean;
  activeView: '3d' | '2d';
  backendOnline: boolean | null;
  backendProvider: string | null;

  // Active Project state
  activeProjectId: string;
  activeProjectName: string;
  room: RoomDimensions;
  openings: RoomOpening[];
  furniture: FurnitureInstance[];
  selectedFurnitureId: string | null;

  // Preferences & Context
  preferences: DesignPreferences;
  referenceImages: ImagePayload[];
  activePalette: PaletteSwatch[];

  // Projects list
  projects: RoomProject[];

  // App Settings & User Profile
  settings: AppSettings;

  // Activity History
  activityHistory: ActivityItem[];

  // AI Generation & Preview State
  isGenerating: boolean;
  generationError: string | null;
  proposedDesign: AIProposedDesign | null;
  layoutOptions: AIProposedDesign[];
  validationReport: ValidationReport | null;
  generationMeta: { model: string; generatedAt: string; imagesUsed: number } | null;
  isPreviewing: boolean;
  previousFurniture: FurnitureInstance[] | null;
  previousFinishes: { room: RoomDimensions; palette: PaletteSwatch[] } | null;

  // AI Suggestions / Room Review State
  isSuggesting: boolean;
  suggestionError: string | null;
  suggestionReport: DesignSuggestionReport | null;
  suggestionGeometryIssues: string[];
  suggestionMeta: { model: string; generatedAt: string } | null;

  // Actions
  openStudio: () => void;
  closeStudio: () => void;
  setActiveView: (view: '3d' | '2d') => void;
  checkBackend: () => Promise<boolean>;
  initFromStorage: () => void;

  setRoomDimensions: (dims: Partial<RoomDimensions>) => void;
  addOpening: (opening: Omit<RoomOpening, 'id'>) => void;
  updateOpening: (id: string, updates: Partial<RoomOpening>) => void;
  removeOpening: (id: string) => void;

  addFurnitureFromCatalog: (catalogId: string, customPos?: { x: number; z: number }) => void;
  updateFurniture: (id: string, updates: Partial<FurnitureInstance>) => void;
  removeFurniture: (id: string) => void;
  selectFurniture: (id: string | null) => void;

  setPreferences: (prefs: Partial<DesignPreferences>) => void;
  addReferenceImage: (img: ImagePayload) => void;
  removeReferenceImage: (index: number) => void;

  requestAIDesign: (designMode?: 'auto' | 'enhance' | 'replace') => Promise<void>;
  requestAISuggestions: (question?: string) => Promise<void>;
  clearAISuggestions: () => void;
  applyProposedDesign: () => void;
  undoApplyDesign: () => void;
  discardProposedDesign: () => void;
  togglePreviewMode: (preview: boolean) => void;
  resetProject: () => void;

  // Project Management Actions
  createProject: (params: {
    name: string;
    roomType: string;
    width: number;
    length: number;
    height: number;
    budget?: number;
    currency?: string;
    style?: string;
  }) => string;
  loadProject: (id: string) => boolean;
  saveCurrentProject: (updates?: Partial<RoomProject>) => void;
  saveAsNewProject: (name?: string) => string;
  renameProject: (id: string, name: string) => void;
  duplicateProject: (id: string) => string;
  deleteProject: (id: string) => void;
  toggleFavoriteProject: (id: string) => void;

  // Settings & Profile
  updateSettings: (partial: Partial<AppSettings>) => void;

  // Activity & History
  logActivity: (item: Omit<ActivityItem, 'id' | 'timestamp'>) => void;

  // Data Export & Import
  exportAllProjectsJSON: () => string;
  exportSelectedProjectsJSON: (ids: string[]) => string;
  importProjectsJSON: (jsonStr: string) => boolean;
  clearAllLocalData: () => void;

  // Design Concept preset
  applyDesignConcept: (concept: DesignConcept) => void;
}

const DEFAULT_ROOM: RoomDimensions = {
  width: 5.5,
  length: 6.0,
  height: 2.8,
};

const DEFAULT_OPENINGS: RoomOpening[] = [
  { id: 'door-1', type: 'door', wall: 'south', offsetFromCorner: 0.6, width: 0.9 },
  { id: 'window-1', type: 'window', wall: 'north', offsetFromCorner: 1.8, width: 1.8 },
  { id: 'window-2', type: 'window', wall: 'east', offsetFromCorner: 2.2, width: 1.4 },
];

const DEFAULT_PALETTE: PaletteSwatch[] = [
  { name: 'Warm Ivory', hex: '#F2EBDD' },
  { name: 'Oatmeal', hex: '#D6CFC4' },
  { name: 'Terracotta', hex: '#B5744C' },
  { name: 'Muted Olive', hex: '#596034' },
];

const INITIAL_FURNITURE: FurnitureInstance[] = [
  {
    id: 'f-bed-1',
    catalogItemId: 'bed-queen-01',
    name: 'Queen Bed',
    category: 'bed',
    position: { x: 2.75, z: 4.8 },
    rotationY: Math.PI,
    dimensions: { width: 1.6, depth: 2.0, height: 0.55 },
    modelPath: '/assets/furniture/queen-bed.glb',
    color: '#CBBBA7',
    price: 85000,
    isResizable: false,
  },
  {
    id: 'f-nightstand-1',
    catalogItemId: 'nightstand-01',
    name: 'Bedside Nightstand (L)',
    category: 'table',
    position: { x: 1.5, z: 5.5 },
    rotationY: Math.PI,
    dimensions: { width: 0.5, depth: 0.4, height: 0.6 },
    modelPath: '/assets/furniture/nightstand.glb',
    color: '#9E8B75',
    price: 18000,
    isResizable: false,
  },
  {
    id: 'f-nightstand-2',
    catalogItemId: 'nightstand-01',
    name: 'Bedside Nightstand (R)',
    category: 'table',
    position: { x: 4.0, z: 5.5 },
    rotationY: Math.PI,
    dimensions: { width: 0.5, depth: 0.4, height: 0.6 },
    modelPath: '/assets/furniture/nightstand.glb',
    color: '#9E8B75',
    price: 18000,
    isResizable: false,
  },
  {
    id: 'f-wardrobe-1',
    catalogItemId: 'wardrobe-3door-01',
    name: '3-Door Wardrobe',
    category: 'storage',
    position: { x: 0.45, z: 2.5 },
    rotationY: -Math.PI / 2,
    dimensions: { width: 1.8, depth: 0.6, height: 2.1 },
    modelPath: '/assets/furniture/wardrobe-3door.glb',
    color: '#D6CFC4',
    price: 120000,
    isResizable: false,
  },
];

const DEFAULT_SETTINGS: AppSettings = {
  units: 'metric',
  reducedMotion: false,
  gridSnapping: true,
  showDimensionLabels: true,
  defaultCurrency: 'USD',
  designerName: 'Alex Mercer',
  designerRole: 'Lead Interior Planner',
  bio: 'Specializing in residential interior planning, warm minimalist palettes, and functional circulation.',
};

const DEFAULT_PROJECT_ID = 'project-master-suite';

const DEFAULT_PROJECTS: RoomProject[] = [
  {
    id: DEFAULT_PROJECT_ID,
    name: 'Master Suite Sanctuary',
    description: 'A calm, light-filled master bedroom with warm earth tones and generous walking clearance.',
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date().toISOString(),
    room: DEFAULT_ROOM,
    openings: DEFAULT_OPENINGS,
    furniture: INITIAL_FURNITURE,
    preferences: {
      roomType: 'Bedroom',
      style: 'Warm Minimalist',
      brief: 'A calm, cosy master bedroom with warm earth tones, spacious circulation, and natural bedside lighting.',
      budget: 350000,
      currency: 'USD',
      maxFurnitureItems: 8,
    },
    activePalette: DEFAULT_PALETTE,
    thumbnail:
      'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=800',
    isFavorite: true,
  },
  {
    id: 'project-japandi-study',
    name: 'Japandi Creative Studio',
    description: 'Minimalist home office with organic textures, focused desk placement, and uncluttered perimeter.',
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    room: { width: 4.2, length: 4.8, height: 2.8 },
    openings: [
      { id: 'op-1', type: 'door', wall: 'south', offsetFromCorner: 0.5, width: 0.9 },
      { id: 'op-2', type: 'window', wall: 'north', offsetFromCorner: 1.2, width: 1.8 },
    ],
    furniture: [
      {
        id: 'f-desk-1',
        catalogItemId: 'desk-study-01',
        name: 'Writing Desk',
        category: 'table',
        position: { x: 2.1, z: 4.2 },
        rotationY: Math.PI,
        dimensions: { width: 1.4, depth: 0.6, height: 0.75 },
        modelPath: '/assets/furniture/desk.glb',
        color: '#BCA88D',
        price: 48000,
        isResizable: false,
      },
      {
        id: 'f-chair-1',
        catalogItemId: 'chair-desk-01',
        name: 'Desk Chair',
        category: 'seating',
        position: { x: 2.1, z: 3.4 },
        rotationY: 0,
        dimensions: { width: 0.6, depth: 0.6, height: 0.85 },
        modelPath: '/assets/furniture/chair.glb',
        color: '#5E6754',
        price: 24000,
        isResizable: false,
      },
      {
        id: 'f-plant-1',
        catalogItemId: 'plant-monstera-01',
        name: 'Potted Monstera Plant',
        category: 'decor',
        position: { x: 3.6, z: 4.1 },
        rotationY: 0,
        dimensions: { width: 0.5, depth: 0.5, height: 0.8 },
        modelPath: '/assets/furniture/plant.glb',
        color: '#5E7A45',
        price: 12000,
        isResizable: false,
      },
    ],
    preferences: {
      roomType: 'Study / Home Office',
      style: 'Japandi',
      brief: 'Quiet focused office with natural light, organic materials, and clean cable-free aesthetics.',
      budget: 180000,
      currency: 'USD',
      maxFurnitureItems: 6,
    },
    activePalette: [
      { name: 'Wabi Sand', hex: '#ECE6DA' },
      { name: 'Charcoal Wash', hex: '#2B2927' },
      { name: 'Earthy Clay', hex: '#C28460' },
      { name: 'Shoji Pine', hex: '#8C9469' },
    ],
    thumbnail:
      'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=800',
    isFavorite: false,
  },
];

// Storage keys — base (legacy / user-scoped)
const STORAGE_KEY = 'roomwise_project_v1';
const PROJECTS_STORAGE_KEY = 'roomwise_projects_v2';
const ACTIVE_PROJECT_STORAGE_KEY = 'roomwise_active_project_v1';
const SETTINGS_STORAGE_KEY = 'roomwise_settings_v1';
const ACTIVITY_STORAGE_KEY = 'roomwise_activity_v1';

// Per-user key helpers
function getUserId(): string {
  // Avoid circular dep by reading from localStorage directly
  if (typeof window === 'undefined') return 'guest';
  try {
    const session = localStorage.getItem('roomwise_session_v1');
    return session ? JSON.parse(session) : 'guest';
  } catch {
    return 'guest';
  }
}
const projectsKey = (uid: string) => `roomwise_projects_v2_${uid}`;
const activeKey = (uid: string) => `roomwise_active_project_v1_${uid}`;
const scopedKey = (key: string, uid = getUserId()) => uid === 'guest' ? key : `${key}_${uid}`;

function safeStorageGet<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeStorageSet<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  // The legacy snapshot belongs to guests. Signed-in edits already save to the project list.
  if (key === STORAGE_KEY && getUserId() !== 'guest') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or private browsing
  }
}

/** Save projects list to the current user's scoped key */
function saveProjectsToStorage(projects: RoomProject[]): void {
  const uid = getUserId();
  safeStorageSet(uid !== 'guest' ? projectsKey(uid) : PROJECTS_STORAGE_KEY, projects);
}

/** Save active project id to the current user's scoped key */
function saveActiveToStorage(id: string): void {
  const uid = getUserId();
  safeStorageSet(uid !== 'guest' ? activeKey(uid) : ACTIVE_PROJECT_STORAGE_KEY, id);
}

// Repair only the room being opened. Never drop pieces from a crowded saved room.
function restoreLayout(project: RoomProject) {
  const original = project.furniture;
  if (!hasOverlap(original)) return { furniture: original, placementMessage: null };
  const repaired = separateFurniture(project);
  if (!repaired || hasOverlap(repaired)) {
    return { furniture: original, placementMessage: 'No clear space found. Move or remove a piece to separate the furniture.' };
  }
  return { furniture: repaired, placementMessage: 'Moved overlapping furniture to clear floor space.' };
}

function resetDesignState() {
  return {
    isSuggesting: false, suggestionError: null, suggestionReport: null,
    suggestionGeometryIssues: [], suggestionMeta: null,
    placementMessage: null,
    referenceImages: [], isGenerating: false, generationError: null,
    proposedDesign: null, layoutOptions: [], validationReport: null, generationMeta: null,
    isPreviewing: false, previousFurniture: null, previousFinishes: null,
  };
}

export const useRoomStore = create<RoomState>((set, get) => ({
  separateItems: () => {
    const furniture = separateFurniture(get());
    if (!furniture) {
      set({placementMessage: 'Could not separate everything. Move or remove a piece to free up space.'});
      return;
    }
    set({furniture, placementMessage: null});
    get().saveCurrentProject();
  },
  isStudioOpen: false,
  hasInitialized: false,
  activeView: '3d',
  backendOnline: null,
  backendProvider: null,

  activeProjectId: DEFAULT_PROJECT_ID,
  activeProjectName: 'Master Suite Sanctuary',
  room: DEFAULT_ROOM,
  openings: DEFAULT_OPENINGS,
  furniture: INITIAL_FURNITURE,
  selectedFurnitureId: null,

  preferences: {
    roomType: 'Bedroom',
    style: 'Warm Minimalist',
    brief: 'A calm, cosy master bedroom with warm earth tones, spacious circulation, and natural bedside lighting.',
    budget: 350000,
    currency: 'USD',
    maxFurnitureItems: 8,
  },
  activePalette: DEFAULT_PALETTE,

  projects: DEFAULT_PROJECTS,
  settings: DEFAULT_SETTINGS,
  activityHistory: [
    {
      id: 'act-1',
      type: 'project_created',
      title: 'Project Initialized',
      description: 'Master Suite Sanctuary created with 5.5m × 6.0m layout.',
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      projectId: DEFAULT_PROJECT_ID,
      projectName: 'Master Suite Sanctuary',
    },
    {
      id: 'act-2',
      type: 'ai_generated',
      title: 'AI Proposal Verified',
      description: 'Groq AI generated Warm Minimalist arrangement with zero collisions.',
      timestamp: new Date(Date.now() - 3600000 * 5).toISOString(),
      projectId: DEFAULT_PROJECT_ID,
      projectName: 'Master Suite Sanctuary',
    },
  ],

  ...resetDesignState(),

  initFromStorage: () => {
    if (get().hasInitialized) return;

    const uid = getUserId();
    const pKey = uid !== 'guest' ? projectsKey(uid) : PROJECTS_STORAGE_KEY;
    const aKey = uid !== 'guest' ? activeKey(uid) : ACTIVE_PROJECT_STORAGE_KEY;
    const sKey = scopedKey(SETTINGS_STORAGE_KEY, uid);
    const acKey = scopedKey(ACTIVITY_STORAGE_KEY, uid);

    // 1. Load Settings
    const savedSettings = safeStorageGet<AppSettings>(sKey);
    const savedActivities = safeStorageGet<ActivityItem[]>(acKey);
    set({
      settings: { ...DEFAULT_SETTINGS, ...savedSettings },
      activityHistory: Array.isArray(savedActivities) ? savedActivities : [],
      selectedFurnitureId: null,
      ...resetDesignState(),
    });

    // 3. Load Projects (user-scoped key first, then legacy global key for test user migration)
    let savedProjects = safeStorageGet<RoomProject[]>(pKey);
    if (!savedProjects) {
      // For test user: migrate old unscoped data on first login
      if (uid === 'user-test') {
        const legacyProjects = safeStorageGet<RoomProject[]>(PROJECTS_STORAGE_KEY);
        if (legacyProjects && legacyProjects.length > 0) {
          savedProjects = legacyProjects;
          safeStorageSet(pKey, savedProjects);
        }
      }
    }

    if (savedProjects && Array.isArray(savedProjects)) {
      if (savedProjects.length === 0) {
        set({ hasInitialized: true, projects: [] });
        return;
      }
      const savedActiveId = safeStorageGet<string>(aKey);
      const activeProj =
        (savedActiveId && savedProjects.find((p) => p.id === savedActiveId)) ||
        savedProjects[0];

      set({
        hasInitialized: true,
        projects: savedProjects,
        activeProjectId: activeProj.id,
        activeProjectName: activeProj.name,
        room: activeProj.room,
        openings: activeProj.openings,
        ...restoreLayout(activeProj),
        preferences: activeProj.preferences,
        activePalette: activeProj.activePalette,
      });
      safeStorageSet(aKey, activeProj.id);
      return;
    }

    // 4. Backwards compatibility with single-project storage (v1) — only for test/guest
    if (uid === 'user-test' || uid === 'guest') {
      const legacyState = safeStorageGet<Partial<RoomState>>(STORAGE_KEY);
      if (legacyState && legacyState.room) {
        const legacyProject: RoomProject = {
          id: DEFAULT_PROJECT_ID,
          name: 'Master Suite Sanctuary',
          description: 'Restored from local workspace session.',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          room: legacyState.room,
          openings: legacyState.openings || DEFAULT_OPENINGS,
          furniture: legacyState.furniture || INITIAL_FURNITURE,
          preferences: legacyState.preferences || {
            roomType: 'Bedroom',
            style: 'Warm Minimalist',
            brief: 'A calm, cosy master bedroom with warm earth tones, spacious circulation.',
          },
          activePalette: legacyState.activePalette || DEFAULT_PALETTE,
          thumbnail: DEFAULT_PROJECTS[0].thumbnail,
          isFavorite: true,
        };

        const projects = [legacyProject, DEFAULT_PROJECTS[1]];
        set({
          hasInitialized: true,
          projects,
          activeProjectId: legacyProject.id,
          activeProjectName: legacyProject.name,
          room: legacyProject.room,
          openings: legacyProject.openings,
          ...restoreLayout(legacyProject),
          preferences: legacyProject.preferences,
          activePalette: legacyProject.activePalette,
        });
        safeStorageSet(pKey, projects);
        safeStorageSet(aKey, legacyProject.id);
        return;
      }

      // First-ever visit for test/guest: seed default projects under test profile
      safeStorageSet(pKey, DEFAULT_PROJECTS);
      safeStorageSet(aKey, DEFAULT_PROJECT_ID);
      set({
        hasInitialized: true,
        projects: DEFAULT_PROJECTS,
        activeProjectId: DEFAULT_PROJECTS[0].id,
        activeProjectName: DEFAULT_PROJECTS[0].name,
        room: DEFAULT_PROJECTS[0].room,
        openings: DEFAULT_PROJECTS[0].openings,
        furniture: DEFAULT_PROJECTS[0].furniture,
        preferences: DEFAULT_PROJECTS[0].preferences,
        activePalette: DEFAULT_PROJECTS[0].activePalette,
      });
      return;
    }

    // First-ever visit for a newly created user: start with an empty projects list
    safeStorageSet(pKey, []);
    set({ hasInitialized: true, projects: [] });
  },

  openStudio: () => {
    get().initFromStorage();
    set({ isStudioOpen: true });
    get().checkBackend();
  },

  closeStudio: () => {
    get().saveCurrentProject();
    set({ isStudioOpen: false });
  },

  setActiveView: (view) => set({ activeView: view }),

  checkBackend: async () => {
    const health = await checkBackendHealth();
    const online = health !== null && health.status === 'ok';
    set({ backendOnline: online, backendProvider: online ? (health?.provider ?? null) : null });
    return online;
  },

  setRoomDimensions: (dims) => {
    set((state) => {
      const newRoom = { ...state.room, ...dims };
      const openings = state.openings.map(opening => fitOpeningToWall(opening, newRoom));
      safeStorageSet(STORAGE_KEY, {
        room: newRoom,
        openings,
        furniture: state.furniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return { room: newRoom, openings };
    });
    get().saveCurrentProject();
  },

  addOpening: (op) => {
    set((state) => {
      const newOpenings = [...state.openings, fitOpeningToWall({ ...op, id: `op-${Date.now()}` }, state.room)];
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: newOpenings,
        furniture: state.furniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return { openings: newOpenings };
    });
    get().saveCurrentProject();
  },

  updateOpening: (id, updates) => {
    set((state) => {
      const newOpenings = state.openings.map((o) => (o.id === id ? fitOpeningToWall({ ...o, ...updates }, state.room) : o));
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: newOpenings,
        furniture: state.furniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return { openings: newOpenings };
    });
    get().saveCurrentProject();
  },

  removeOpening: (id) => {
    set((state) => {
      const newOpenings = state.openings.filter((o) => o.id !== id);
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: newOpenings,
        furniture: state.furniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return { openings: newOpenings };
    });
    get().saveCurrentProject();
  },

  addFurnitureFromCatalog: (catalogId, customPos) => {
    const item = FURNITURE_CATALOG.find((c) => c.id === catalogId);
    if (!item) return;

    set((state) => {
      let pos = customPos ?? {
        x: Number((state.room.width / 2).toFixed(2)),
        z: Number((state.room.length / 2).toFixed(2)),
      };
      let rotY = 0;
      const dims = { ...item.dimensions };

      // Auto-snap curtains onto the first window in the room
      if (!customPos && item.id.includes('curtain')) {
        const win = state.openings.find((o) => o.type === 'window');
        if (win) {
          const along = win.offsetFromCorner + win.width / 2;
          const wallInset = item.dimensions.depth / 2 + 0.02;
          dims.width = Number(Math.max(1.2, win.width + 0.36).toFixed(2));
          if (win.wall === 'north') {
            pos = { x: Number(along.toFixed(2)), z: Number((state.room.length - wallInset).toFixed(2)) };
            rotY = Number(Math.PI.toFixed(4));
          } else if (win.wall === 'south') {
            pos = { x: Number(along.toFixed(2)), z: Number(wallInset.toFixed(2)) };
            rotY = 0;
          } else if (win.wall === 'west') {
            pos = { x: Number(wallInset.toFixed(2)), z: Number(along.toFixed(2)) };
            rotY = Number((-Math.PI / 2).toFixed(4));
          } else {
            pos = { x: Number((state.room.width - wallInset).toFixed(2)), z: Number(along.toFixed(2)) };
            rotY = Number((Math.PI / 2).toFixed(4));
          }
        }
      }

      const selected = state.furniture.find(f => f.id === state.selectedFurnitureId);
      const available = (f: FurnitureInstance) => f.category === 'table' && !state.furniture.some(child => child.supportId === f.id);
      const support = item.id === 'ceramic-vase' ? (selected && available(selected) ? selected : state.furniture.find(available)) : undefined;
      if (support) pos = { ...support.position };
      if (item.id === 'wall-print') pos = { x: state.room.width / 2, z: dims.depth / 2 };
      const newInstance: FurnitureInstance = {
        supportId: support?.id,
        elevation: support?.dimensions.height ?? (item.id === 'wall-print' ? 1.4 : 0),
        id: `f-${item.id}-${Date.now()}`,
        catalogItemId: item.id,
        name: item.name,
        category: item.category,
        position: pos,
        rotationY: rotY,
        dimensions: dims,
        modelPath: item.modelPath,
        color: item.defaultColor,
        price: item.price,
        isResizable: item.isResizable ?? false,
      };
      const placed = findSpace(newInstance, state);
      if (!placed) return {placementMessage: `No clear spot for ${item.name}. Move another item or choose a smaller piece.`};
      const newFurniture = [...state.furniture, placed];
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: state.openings,
        furniture: newFurniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return {
        furniture: newFurniture,
        selectedFurnitureId: newInstance.id,
        placementMessage: null,
      };
    });

    if (get().placementMessage) return;
    get().logActivity({
      type: 'furniture_added',
      title: 'Furniture Added',
      description: `Placed ${item.name} into ${get().activeProjectName}.`,
      projectId: get().activeProjectId,
      projectName: get().activeProjectName,
    });
    get().saveCurrentProject();
  },

  updateFurniture: (id, updates) => {
    set((state) => {
      const parent = state.furniture.find(f => f.id === id);
      if (!parent) return state;
      const target = updates.position;
      if (parent && target) {
        if (parent.supportId && !('supportId' in updates)) updates = { ...updates, supportId: undefined, elevation: 0 };
        if (parent.catalogItemId === 'wall-print') {
          const {x,z} = target;
          const {width,length} = state.room;
          const distances = [z, width-x, length-z, x];
          const side = distances.indexOf(Math.min(...distances));
          const along = (v:number,max:number) => Math.max(parent.dimensions.width/2, Math.min(max-parent.dimensions.width/2,v));
          const gap = parent.dimensions.depth/2;
          updates = { ...updates, elevation: 1.4, rotationY: [0,Math.PI/2,Math.PI,-Math.PI/2][side],
            position: side % 2 ? { x: side === 1 ? width-gap : gap, z: along(z,length) } : { x: along(x,width), z: side === 2 ? length-gap : gap } };
        }
      }
      if (parent.supportId && !updates.supportId && target?.x === parent.position.x && target.z === parent.position.z) {
        const floor = findSpace({...parent, ...updates}, state);
        if (!floor) return {placementMessage: 'No clear floor space for this item.'};
        updates = {...updates, position: floor.position};
      }
      const newFurniture = state.furniture.map(f => {
        if (f.id === id) return { ...f, ...updates };
        if (f.supportId === id && parent) return {
          ...f, position: { ...(updates.position ?? parent.position) }, elevation: (updates.dimensions ?? parent.dimensions).height,
        };
        return f;
      });
      if (updates.position || updates.dimensions || updates.rotationY !== undefined || updates.elevation !== undefined) {
        for (const candidate of newFurniture) {
          if (candidate.id !== id && candidate.supportId !== id) continue;
          const message = placementError(candidate, {...state, furniture: newFurniture});
          if (message) return {placementMessage: message};
        }
      }
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: state.openings,
        furniture: newFurniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return { furniture: newFurniture, placementMessage: null };
    });
    if (!get().placementMessage) get().saveCurrentProject();
  },

  removeFurniture: (id) => {
    set((state) => {
      const newFurniture = state.furniture.filter((f) => f.id !== id).map(f => f.supportId === id ? { ...f, supportId: undefined, elevation: 0 } : f);
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: state.openings,
        furniture: newFurniture,
        preferences: state.preferences,
        activePalette: state.activePalette,
      });
      return {
        furniture: newFurniture,
        selectedFurnitureId: state.selectedFurnitureId === id ? null : state.selectedFurnitureId,
        placementMessage: null,
      };
    });
    get().saveCurrentProject();
  },

  selectFurniture: (id) => set({ selectedFurnitureId: id, placementMessage: null }),

  setPreferences: (prefs) => {
    set((state) => {
      const newPreferences = { ...state.preferences, ...prefs };
      safeStorageSet(STORAGE_KEY, {
        room: state.room,
        openings: state.openings,
        furniture: state.furniture,
        preferences: newPreferences,
        activePalette: state.activePalette,
      });
      return { preferences: newPreferences };
    });
    get().saveCurrentProject();
  },

  addReferenceImage: (img) => {
    set((state) => {
      if (state.referenceImages.length >= 4) return state;
      return { referenceImages: [...state.referenceImages, img] };
    });
  },

  removeReferenceImage: (index) => {
    set((state) => ({
      referenceImages: state.referenceImages.filter((_, i) => i !== index),
    }));
  },

  requestAIDesign: async (designMode = 'auto') => {
    if (get().isGenerating) return;
    const { room, openings, preferences, referenceImages, furniture, activeProjectId, activeProjectName } = get();

    set({
      isGenerating: true,
      generationError: null,
      proposedDesign: null,
      validationReport: null,
    });

    try {
      const response = await generateAIDesign(
        room,
        openings,
        preferences,
        referenceImages,
        furniture,
        designMode,
      );

      if (get().referenceImages !== referenceImages) return;
      const options = [response.design, ...(response.alternatives ?? [])].filter(design => !hasOverlap(design.furniture));
      if (!options.length) throw new Error('The proposed furniture overlaps. Try fewer pieces or free up space in the room.');
      set({
        isGenerating: false,
        proposedDesign: options[0],
        layoutOptions: options,
        validationReport: response.validation,
        generationMeta: response.meta,
        isPreviewing: true,
        backendOnline: true,
      });

      get().logActivity({
        type: 'ai_generated',
        title: 'AI Proposal Generated',
        description: `Generated ${response.design.styleName} layout with ${response.design.furniture.length} items.`,
        projectId: activeProjectId,
        projectName: activeProjectName,
      });
    } catch (err) {
      if (get().referenceImages !== referenceImages) return;
      console.error('[RoomWise] AI Generation failed:', err);
      const message = err instanceof Error ? err.message : 'Unknown generation error occurred.';
      set({
        isGenerating: false,
        generationError: message,
        isPreviewing: false,
      });
    }
  },

  requestAISuggestions: async (question?: string) => {
    if (get().isSuggesting) return;
    const { room, openings, preferences, furniture, activeProjectId } = get();
    set({
      isSuggesting: true,
      suggestionError: null,
    });

    try {
      const response = await suggestAIDesign(room, openings, preferences, furniture, question);
      if (get().activeProjectId !== activeProjectId || !get().isSuggesting) return;
      set({
        isSuggesting: false,
        suggestionReport: response.report,
        suggestionGeometryIssues: response.geometryIssues,
        suggestionMeta: response.meta,
        backendOnline: true,
      });
    } catch (err) {
      if (get().activeProjectId !== activeProjectId || !get().isSuggesting) return;
      console.error('[RoomWise] AI Suggestions failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to analyze room layout.';
      set({
        isSuggesting: false,
        suggestionError: message,
      });
    }
  },

  clearAISuggestions: () => {
    set({
      suggestionReport: null,
      suggestionError: null,
      suggestionGeometryIssues: [],
      suggestionMeta: null,
    });
  },

  applyProposedDesign: () => {
    const { proposedDesign, activeProjectId, activeProjectName } = get();
    if (!proposedDesign) return;
    if (hasOverlap(proposedDesign.furniture)) {
      set({placementMessage: 'This layout contains overlapping furniture. Choose another arrangement.'});
      return;
    }

    set((state) => {
      const updatedFurniture = [...proposedDesign.furniture];
      const updatedPalette = proposedDesign.palette.length > 0 ? proposedDesign.palette : state.activePalette;

      // Apply wall/floor colors & textures from AI's 60-30-10 color decisions
      let updatedRoom = { ...state.room };
      if (proposedDesign.roomColors) {
        const rc = proposedDesign.roomColors;
        if (rc.walls && Object.keys(rc.walls).length > 0) {
          updatedRoom = { ...updatedRoom, wallColors: { ...updatedRoom.wallColors, ...rc.walls } };
        }
        if (rc.wallTexture) {
          updatedRoom = { ...updatedRoom, wallTexture: rc.wallTexture };
        }
        if (rc.floor) {
          updatedRoom = { ...updatedRoom, floorColor: rc.floor };
        }
        if (rc.floorMaterial) {
          updatedRoom = { ...updatedRoom, floorMaterial: rc.floorMaterial };
        }
      }

      const newState = {
        ...state,
        room: updatedRoom,
        previousFurniture: [...state.furniture],
        previousFinishes: { room: state.room, palette: state.activePalette },
        furniture: updatedFurniture,
        activePalette: updatedPalette,
        isPreviewing: false,
        proposedDesign: null,
        validationReport: null,
        selectedFurnitureId: null,
      };
      safeStorageSet(STORAGE_KEY, {
        room: newState.room,
        openings: newState.openings,
        furniture: newState.furniture,
        preferences: newState.preferences,
        activePalette: newState.activePalette,
      });
      return newState;
    });

    get().logActivity({
      type: 'style_applied',
      title: 'Design Applied',
      description: `Applied ${proposedDesign.styleName} layout to room.`,
      projectId: activeProjectId,
      projectName: activeProjectName,
    });
    get().saveCurrentProject();
  },

  undoApplyDesign: () => {
    const { previousFurniture, previousFinishes } = get();
    if (!previousFurniture) return;

    set((state) => {
      const newState = {
        ...state,
        furniture: previousFurniture,
        room: previousFinishes ? {
          ...state.room,
          wallColors: previousFinishes.room.wallColors,
          floorColor: previousFinishes.room.floorColor,
          floorMaterial: previousFinishes.room.floorMaterial,
          wallTexture: previousFinishes.room.wallTexture,
        } : state.room,
        activePalette: previousFinishes?.palette ?? state.activePalette,
        previousFinishes: null,
        previousFurniture: null,
        selectedFurnitureId: null,
      };
      safeStorageSet(STORAGE_KEY, {
        room: newState.room,
        openings: newState.openings,
        furniture: newState.furniture,
        preferences: newState.preferences,
        activePalette: newState.activePalette,
      });
      return newState;
    });
    get().saveCurrentProject();
  },

  discardProposedDesign: () => {
    set({
      isPreviewing: false,
      proposedDesign: null,
      validationReport: null,
      generationError: null,
    });
  },

  togglePreviewMode: (preview) => {
    set({ isPreviewing: preview });
  },

  resetProject: () => {
    set({
      room: DEFAULT_ROOM,
      openings: DEFAULT_OPENINGS,
      furniture: INITIAL_FURNITURE,
      selectedFurnitureId: null,
      activePalette: DEFAULT_PALETTE,
      ...resetDesignState(),
    });
    get().saveCurrentProject();
  },

  // ── Project Management Actions ─────────────────────────────────────────────
  createProject: ({ name, roomType, width, length, height, style, budget, currency }) => {
    const id = `project-${Date.now()}`;
    const newRoom: RoomDimensions = { width, length, height };
    const openings: RoomOpening[] = [
      { id: `op-${Date.now()}-1`, type: 'door', wall: 'south', offsetFromCorner: 0.6, width: 0.9 },
      { id: `op-${Date.now()}-2`, type: 'window', wall: 'north', offsetFromCorner: Number((width * 0.3).toFixed(1)), width: 1.6 },
    ];
    const newProject: RoomProject = {
      id,
      name,
      description: `Custom ${roomType} layout created in RoomWise.`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      room: newRoom,
      openings: openings.map(opening => fitOpeningToWall(opening, newRoom)),
      furniture: [],
      preferences: {
        roomType,
        style: style || 'Warm Minimalist',
        brief: `Spacious, functional ${roomType.toLowerCase()} layout with natural lighting and considered flow.`,
        budget,
        currency: currency || get().settings.defaultCurrency || 'USD',
        maxFurnitureItems: 8,
      },
      activePalette: DEFAULT_PALETTE,
      thumbnail:
        'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=800',
      isFavorite: false,
    };

    set((state) => {
      const updatedProjects = [newProject, ...state.projects];
      saveProjectsToStorage(updatedProjects);
      saveActiveToStorage(id);
      return {
        hasInitialized: true,
        projects: updatedProjects,
        activeProjectId: id,
        activeProjectName: name,
        room: newProject.room,
        openings: newProject.openings,
        furniture: newProject.furniture,
        preferences: newProject.preferences,
        activePalette: newProject.activePalette,
        selectedFurnitureId: null,
        ...resetDesignState(),
      };
    });

    get().logActivity({
      type: 'project_created',
      title: 'New Room Created',
      description: `Created project "${name}" (${width}m × ${length}m ${roomType}).`,
      projectId: id,
      projectName: name,
    });

    return id;
  },

  loadProject: (id: string) => {
    get().initFromStorage();
    const { activeProjectId } = get();
    if (activeProjectId !== id && get().projects.some(p => p.id === activeProjectId)) {
      get().saveCurrentProject();
    }
    const proj = get().projects.find((p) => p.id === id);
    if (!proj) return false;

    set({
      activeProjectId: proj.id,
      activeProjectName: proj.name,
      room: proj.room,
      openings: proj.openings,
      preferences: proj.preferences,
      activePalette: proj.activePalette,
      selectedFurnitureId: null,
      ...resetDesignState(),
      ...restoreLayout(proj),
    });

    saveActiveToStorage(proj.id);
    safeStorageSet(STORAGE_KEY, {
      room: proj.room,
      openings: proj.openings,
      furniture: get().furniture,
      preferences: proj.preferences,
      activePalette: proj.activePalette,
    });

    return true;
  },

  saveCurrentProject: (updates) => {
    const { activeProjectId, activeProjectName, room, openings, furniture, preferences, activePalette, projects } = get();
    const now = new Date().toISOString();
    const exists = projects.some((p) => p.id === activeProjectId);

    const updatedProjects = exists
      ? projects.map((p) =>
          p.id === activeProjectId
            ? {
                ...p,
                ...updates,
                room,
                openings,
                furniture,
                preferences,
                activePalette,
                updatedAt: now,
              }
            : p,
        )
      : [
          {
            id: activeProjectId,
            name: activeProjectName,
            description: `Custom ${preferences.roomType} layout created in RoomWise.`,
            createdAt: now,
            updatedAt: now,
            room,
            openings,
            furniture,
            preferences,
            activePalette,
            thumbnail: DEFAULT_PROJECTS[0].thumbnail,
            isFavorite: false,
            ...updates,
          },
          ...projects,
        ];

    set({ projects: updatedProjects });
    saveProjectsToStorage(updatedProjects);
    saveActiveToStorage(activeProjectId);
  },

  saveAsNewProject: (customName) => {
    get().saveCurrentProject();
    const { activeProjectName, room, openings, furniture, preferences, activePalette, projects } = get();
    const id = `project-${Date.now()}`;
    const now = new Date().toISOString();
    const name = customName?.trim() || `${activeProjectName} (Copy)`;

    const newProject: RoomProject = {
      id,
      name,
      description: `Saved variation of ${activeProjectName}.`,
      createdAt: now,
      updatedAt: now,
      room: { ...room },
      openings: openings.map((o) => ({ ...o })),
      furniture: furniture.map((f) => ({
        ...f,
        position: { ...f.position },
        dimensions: { ...f.dimensions },
      })),
      preferences: { ...preferences },
      activePalette: activePalette.map((p) => ({ ...p })),
      thumbnail: DEFAULT_PROJECTS[0].thumbnail,
      isFavorite: false,
    };

    const updatedProjects = [newProject, ...projects];
    set({
      projects: updatedProjects,
      activeProjectId: id,
      activeProjectName: name,
      selectedFurnitureId: null,
      ...resetDesignState(),
    });
    saveProjectsToStorage(updatedProjects);
    saveActiveToStorage(id);

    get().logActivity({
      type: 'project_created',
      title: 'Saved As New Interior',
      description: `Saved "${name}" as a separate interior project.`,
      projectId: id,
      projectName: name,
    });

    return id;
  },

  renameProject: (id, name) => {
    set((state) => {
      const updated = state.projects.map((p) => (p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p));
      saveProjectsToStorage(updated);
      return {
        projects: updated,
        activeProjectName: state.activeProjectId === id ? name : state.activeProjectName,
      };
    });
  },

  duplicateProject: (id) => {
    const { projects } = get();
    const source = projects.find((p) => p.id === id);
    if (!source) return id;

    const newId = `project-${Date.now()}`;
    const clone: RoomProject = {
      ...source,
      id: newId,
      name: `${source.name} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isFavorite: false,
    };

    set((state) => {
      const updated = [clone, ...state.projects];
      saveProjectsToStorage(updated);
      return { projects: updated };
    });

    get().logActivity({
      type: 'project_created',
      title: 'Project Duplicated',
      description: `Created copy of "${source.name}".`,
      projectId: newId,
      projectName: clone.name,
    });

    return newId;
  },

  deleteProject: (id) => {
    set((state) => {
      const updated = state.projects.filter((p) => p.id !== id);
      saveProjectsToStorage(updated);

      if (state.activeProjectId === id) {
        const next = updated[0] || DEFAULT_PROJECTS[0];
        return {
          projects: updated,
          activeProjectId: next.id,
          activeProjectName: next.name,
          room: next.room,
          openings: next.openings,
          preferences: next.preferences,
          activePalette: next.activePalette,
          ...resetDesignState(),
          ...restoreLayout(next),
        };
      }
      return { projects: updated };
    });
  },

  toggleFavoriteProject: (id) => {
    set((state) => {
      const updated = state.projects.map((p) => (p.id === id ? { ...p, isFavorite: !p.isFavorite } : p));
      saveProjectsToStorage(updated);
      return { projects: updated };
    });
  },

  // ── Settings ───────────────────────────────────────────────────────────────
  updateSettings: (partial) => {
    set((state) => {
      const newSettings = { ...state.settings, ...partial };
      safeStorageSet(scopedKey(SETTINGS_STORAGE_KEY), newSettings);
      if (partial.defaultCurrency && partial.defaultCurrency !== state.preferences.currency) {
        const nextPrefs = { ...state.preferences, currency: partial.defaultCurrency };
        const updatedProjects = state.projects.map((p) =>
          p.id === state.activeProjectId
            ? { ...p, preferences: { ...p.preferences, currency: partial.defaultCurrency } }
            : p,
        );
        saveProjectsToStorage(updatedProjects);
        return { settings: newSettings, preferences: nextPrefs, projects: updatedProjects };
      }
      return { settings: newSettings };
    });
  },

  // ── Activity History ───────────────────────────────────────────────────────
  logActivity: (item) => {
    set((state) => {
      const newItem: ActivityItem = {
        ...item,
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      const updated = [newItem, ...state.activityHistory.slice(0, 49)]; // keep latest 50
      safeStorageSet(scopedKey(ACTIVITY_STORAGE_KEY), updated);
      return { activityHistory: updated };
    });
  },

  // ── Data Export & Import ───────────────────────────────────────────────────
  exportAllProjectsJSON: () => {
    const { projects, settings, activityHistory } = get();
    const exportBundle = {
      app: 'RoomWise',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      projects,
      settings,
      activityHistory,
    };
    return JSON.stringify(exportBundle, null, 2);
  },

  exportSelectedProjectsJSON: (ids: string[]) => {
    const { projects, settings } = get();
    const selected = projects.filter((p) => ids.includes(p.id));
    const exportBundle = {
      app: 'RoomWise',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      projects: selected,
      settings,
      activityHistory: [],
    };
    return JSON.stringify(exportBundle, null, 2);
  },

  importProjectsJSON: (jsonStr) => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed?.projects)) return false;
      // Reject incomplete backups before changing either the live room or its saved copy.
      if (parsed.activityHistory !== undefined && !Array.isArray(parsed.activityHistory)) return false;
      if (parsed.settings !== undefined && (!parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) return false;
      for (const project of parsed.projects as RoomProject[]) {
        if (!project?.id || typeof project.id !== 'string' || typeof project.name !== 'string' ||
          typeof project.preferences?.roomType !== 'string' || typeof project.preferences.style !== 'string' ||
          ![project.room?.width, project.room?.length, project.room?.height].every(n => Number.isFinite(n) && n > 0) ||
          !Array.isArray(project.activePalette) || !Array.isArray(project.openings) || !Array.isArray(project.furniture) ||
          project.furniture.some(f => !f?.id || !f.catalogItemId || !f.position || !f.dimensions)) return false;
      }

      const existing = get().projects;
      const incoming = parsed.projects as typeof existing;
      const incomingMap = new Map(incoming.map((p) => [p.id, p]));
      if (incomingMap.size !== incoming.length) return false;
      const merged = [
        ...incoming,
        ...existing.filter((p) => !incomingMap.has(p.id)),
      ];

      set({
        projects: merged,
        settings: parsed.settings ? { ...DEFAULT_SETTINGS, ...parsed.settings } : get().settings,
        activityHistory: parsed.activityHistory || get().activityHistory,
      });

      saveProjectsToStorage(merged);
      if (parsed.settings) safeStorageSet(scopedKey(SETTINGS_STORAGE_KEY), parsed.settings);
      if (parsed.activityHistory) safeStorageSet(scopedKey(ACTIVITY_STORAGE_KEY), parsed.activityHistory);

      if (incoming.length > 0) {
        // Loading must not save the old workspace over a newly restored project.
        set({ activeProjectId: incoming[0].id });
        get().loadProject(incoming[0].id);
      }
      return true;
    } catch {
      return false;
    }
  },

  clearAllLocalData: () => {
    if (typeof window !== 'undefined') {
      if (getUserId() === 'guest') localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(scopedKey(SETTINGS_STORAGE_KEY));
      localStorage.removeItem(scopedKey(ACTIVITY_STORAGE_KEY));
      saveProjectsToStorage(DEFAULT_PROJECTS);
      saveActiveToStorage(DEFAULT_PROJECT_ID);
    }
    set({
      projects: DEFAULT_PROJECTS,
      activeProjectId: DEFAULT_PROJECT_ID,
      activeProjectName: DEFAULT_PROJECTS[0].name,
      room: DEFAULT_ROOM,
      openings: DEFAULT_OPENINGS,
      furniture: INITIAL_FURNITURE,
      preferences: DEFAULT_PROJECTS[0].preferences,
      activePalette: DEFAULT_PALETTE,
      selectedFurnitureId: null,
      settings: DEFAULT_SETTINGS,
      activityHistory: [],
      ...resetDesignState(),
    });
  },

  // ── Apply Design Concept ───────────────────────────────────────────────────
  applyDesignConcept: (concept) => {
    set((state) => {
      const newPreferences: DesignPreferences = {
        ...state.preferences,
        style: concept.style,
        brief: concept.description,
      };
      return {
        preferences: newPreferences,
        activePalette: concept.palette,
      };
    });
    get().saveCurrentProject();
    get().logActivity({
      type: 'style_applied',
      title: 'Concept Applied',
      description: `Loaded "${concept.name}" palette and style into ${get().activeProjectName}.`,
      projectId: get().activeProjectId,
      projectName: get().activeProjectName,
    });
  },
}));
