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
} from '@/types/roomwise';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { generateAIDesign, checkBackendHealth } from '@/lib/roomwiseApi';

export interface RoomState {
  // Studio UI state
  isStudioOpen: boolean;
  activeView: '3d' | '2d';
  backendOnline: boolean | null;

  // Project state
  room: RoomDimensions;
  openings: RoomOpening[];
  furniture: FurnitureInstance[];
  selectedFurnitureId: string | null;

  // Preferences & Context
  preferences: DesignPreferences;
  referenceImages: ImagePayload[];
  activePalette: PaletteSwatch[];

  // AI Generation & Preview State
  isGenerating: boolean;
  generationError: string | null;
  proposedDesign: AIProposedDesign | null;
  validationReport: ValidationReport | null;
  generationMeta: { model: string; generatedAt: string; imagesUsed: number } | null;
  isPreviewing: boolean;
  previousFurniture: FurnitureInstance[] | null;

  // Actions
  openStudio: () => void;
  closeStudio: () => void;
  setActiveView: (view: '3d' | '2d') => void;
  checkBackend: () => Promise<boolean>;
  initFromStorage: () => void;

  setRoomDimensions: (dims: Partial<RoomDimensions>) => void;
  addOpening: (opening: Omit<RoomOpening, 'id'>) => void;
  removeOpening: (id: string) => void;

  addFurnitureFromCatalog: (catalogId: string, customPos?: { x: number; z: number }) => void;
  updateFurniture: (id: string, updates: Partial<FurnitureInstance>) => void;
  removeFurniture: (id: string) => void;
  selectFurniture: (id: string | null) => void;

  setPreferences: (prefs: Partial<DesignPreferences>) => void;
  addReferenceImage: (img: ImagePayload) => void;
  removeReferenceImage: (index: number) => void;

  requestAIDesign: () => Promise<void>;
  applyProposedDesign: () => void;
  undoApplyDesign: () => void;
  discardProposedDesign: () => void;
  togglePreviewMode: (preview: boolean) => void;
  resetProject: () => void;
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
    rotationY: 0,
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
    position: { x: 1.5, z: 4.8 },
    rotationY: 0,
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
    position: { x: 4.0, z: 4.8 },
    rotationY: 0,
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
    rotationY: Math.PI / 2,
    dimensions: { width: 1.8, depth: 0.6, height: 2.1 },
    modelPath: '/assets/furniture/wardrobe-3door.glb',
    color: '#D6CFC4',
    price: 120000,
    isResizable: false,
  },
];

// Helper to save to localStorage
const STORAGE_KEY = 'roomwise_project_v1';

function loadPersistedState(): Partial<RoomState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function persistState(state: Partial<RoomState>) {
  if (typeof window === 'undefined') return;
  try {
    const dataToSave = {
      room: state.room,
      openings: state.openings,
      furniture: state.furniture,
      preferences: state.preferences,
      activePalette: state.activePalette,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  } catch {
    // quota exceeded or private browsing
  }
}

export const useRoomStore = create<RoomState>((set, get) => ({
  isStudioOpen: false,
  activeView: '3d',
  backendOnline: null,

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
  referenceImages: [],
  activePalette: DEFAULT_PALETTE,

  isGenerating: false,
  generationError: null,
  proposedDesign: null,
  validationReport: null,
  generationMeta: null,
  isPreviewing: false,
  previousFurniture: null,

  initFromStorage: () => {
    const saved = loadPersistedState();
    if (saved) {
      set((state) => ({
        room: saved.room ?? state.room,
        openings: saved.openings ?? state.openings,
        furniture: saved.furniture ?? state.furniture,
        preferences: saved.preferences ? { ...state.preferences, ...saved.preferences } : state.preferences,
        activePalette: saved.activePalette ?? state.activePalette,
      }));
    }
  },

  openStudio: () => {
    get().initFromStorage();
    set({ isStudioOpen: true });
    get().checkBackend();
  },

  closeStudio: () => {
    set({ isStudioOpen: false });
  },

  setActiveView: (view) => set({ activeView: view }),

  checkBackend: async () => {
    const health = await checkBackendHealth();
    const online = health !== null && health.status === 'ok';
    set({ backendOnline: online });
    return online;
  },

  setRoomDimensions: (dims) => {
    set((state) => {
      const newRoom = { ...state.room, ...dims };
      persistState({ ...state, room: newRoom });
      return { room: newRoom };
    });
  },

  addOpening: (op) => {
    set((state) => {
      const newOpenings = [...state.openings, { ...op, id: `op-${Date.now()}` }];
      persistState({ ...state, openings: newOpenings });
      return { openings: newOpenings };
    });
  },

  removeOpening: (id) => {
    set((state) => {
      const newOpenings = state.openings.filter((o) => o.id !== id);
      persistState({ ...state, openings: newOpenings });
      return { openings: newOpenings };
    });
  },

  addFurnitureFromCatalog: (catalogId, customPos) => {
    const item = FURNITURE_CATALOG.find((c) => c.id === catalogId);
    if (!item) return;

    set((state) => {
      const pos = customPos ?? {
        x: Number((state.room.width / 2).toFixed(2)),
        z: Number((state.room.length / 2).toFixed(2)),
      };
      const newInstance: FurnitureInstance = {
        id: `f-${item.id}-${Date.now()}`,
        catalogItemId: item.id,
        name: item.name,
        category: item.category,
        position: pos,
        rotationY: 0,
        dimensions: { ...item.dimensions },
        modelPath: item.modelPath,
        color: item.defaultColor,
        price: item.price,
        isResizable: item.isResizable ?? false,
      };
      const newFurniture = [...state.furniture, newInstance];
      persistState({ ...state, furniture: newFurniture });
      return {
        furniture: newFurniture,
        selectedFurnitureId: newInstance.id,
      };
    });
  },

  updateFurniture: (id, updates) => {
    set((state) => {
      const newFurniture = state.furniture.map((f) => (f.id === id ? { ...f, ...updates } : f));
      persistState({ ...state, furniture: newFurniture });
      return { furniture: newFurniture };
    });
  },

  removeFurniture: (id) => {
    set((state) => {
      const newFurniture = state.furniture.filter((f) => f.id !== id);
      persistState({ ...state, furniture: newFurniture });
      return {
        furniture: newFurniture,
        selectedFurnitureId: state.selectedFurnitureId === id ? null : state.selectedFurnitureId,
      };
    });
  },

  selectFurniture: (id) => set({ selectedFurnitureId: id }),

  setPreferences: (prefs) => {
    set((state) => {
      const newPreferences = { ...state.preferences, ...prefs };
      persistState({ ...state, preferences: newPreferences });
      return { preferences: newPreferences };
    });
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

  requestAIDesign: async () => {
    const { room, openings, preferences, referenceImages } = get();

    set({
      isGenerating: true,
      generationError: null,
      proposedDesign: null,
      validationReport: null,
    });

    try {
      const response = await generateAIDesign(room, openings, preferences, referenceImages);

      set({
        isGenerating: false,
        proposedDesign: response.design,
        validationReport: response.validation,
        generationMeta: response.meta,
        isPreviewing: true, // enter preview mode so user inspects before applying
        backendOnline: true,
      });
    } catch (err) {
      console.error('[RoomWise] AI Generation failed:', err);
      const message = err instanceof Error ? err.message : 'Unknown generation error occurred.';
      set({
        isGenerating: false,
        generationError: message,
        isPreviewing: false,
      });
    }
  },

  applyProposedDesign: () => {
    const { proposedDesign } = get();
    if (!proposedDesign) return;

    set((state) => {
      const updatedFurniture = [...proposedDesign.furniture];
      const updatedPalette = proposedDesign.palette.length > 0 ? proposedDesign.palette : state.activePalette;

      const newState = {
        ...state,
        previousFurniture: [...state.furniture],
        furniture: updatedFurniture,
        activePalette: updatedPalette,
        isPreviewing: false,
        proposedDesign: null,
        validationReport: null,
        selectedFurnitureId: null,
      };
      persistState(newState);
      return newState;
    });
  },

  undoApplyDesign: () => {
    const { previousFurniture } = get();
    if (!previousFurniture) return;

    set((state) => {
      const newState = {
        ...state,
        furniture: previousFurniture,
        previousFurniture: null,
        selectedFurnitureId: null,
      };
      persistState(newState);
      return newState;
    });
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
      proposedDesign: null,
      validationReport: null,
      isPreviewing: false,
      generationError: null,
    });
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  },
}));
