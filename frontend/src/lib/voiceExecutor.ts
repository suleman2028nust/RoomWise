import { useRoomStore } from '@/store/roomStore';
import { clampPositionToRoom } from '@/lib/roomGeometry';
import { useAuthStore } from '@/store/authStore';
import { getRoomPreset } from '@/data/roomPresets';
import {
  parseStudioVoiceCommand,
  findProjectByQuery,
  STUDIO_THEME_PRESETS,
} from '@/lib/voiceCommands';
import type { ProjectsVoiceAction } from '@/components/navigation/GlobalVoiceControl';

const FURNITURE_COLOR_CYCLE = [
  '#B5744C', // Terracotta
  '#596034', // Olive
  '#2E4057', // Navy
  '#C4A882', // Sand
  '#3B2D26', // Espresso
  '#E5D8C5', // Beige
  '#8D7B68', // Warm Taupe
  '#9AA08C', // Sage
];

const SURFACE_COLOR_CYCLE = [
  '#F4F1EA', // Warm Cream
  '#E8DFD6', // Soft Sand
  '#9AA08C', // Sage
  '#D4B48C', // Natural Oak
  '#B5A493', // Warm Taupe
  '#2E4057', // Navy
  '#4A4A4A', // Charcoal
  '#B5744C', // Terracotta
];

export type VoiceConfirmRequest =
  | { kind: 'delete-project'; id: string; name: string }
  | { kind: 'reset-room' }
  | { kind: 'clear-workspace' }
  | { kind: 'logout' };

export interface VoiceExecutorContext {
  pathname: string;
  navigate: (path: string) => void;
  showNotice: (ok: boolean, text: string) => void;
  stopListening: () => void;
  setActiveTab?: (tab: 'ai' | 'catalog' | 'room') => void;
  onRequestConfirm?: (req: VoiceConfirmRequest) => void;
}

function downloadJSON(filename: string, jsonStr: string) {
  const a = document.createElement('a');
  a.setAttribute('href', 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonStr));
  a.setAttribute('download', filename);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function dispatchProjectsAction(
  action: ProjectsVoiceAction,
  pathname: string,
  navigate: (path: string) => void,
) {
  if (pathname === '/projects') {
    window.dispatchEvent(new CustomEvent('roomwise:projects-voice', { detail: action }));
  } else {
    (
      window as unknown as { __roomwisePendingProjectsVoice?: ProjectsVoiceAction }
    ).__roomwisePendingProjectsVoice = action;
    navigate('/projects');
  }
}

function requestConfirm(req: VoiceConfirmRequest, ctx: VoiceExecutorContext) {
  if (ctx.onRequestConfirm) {
    ctx.onRequestConfirm(req);
  } else {
    window.dispatchEvent(new CustomEvent('roomwise:voice-confirm', { detail: req }));
  }
}

export function executeVoiceCommandAction(spoken: string, ctx: VoiceExecutorContext) {
  const state = useRoomStore.getState();
  const reportPlacement = (success: string) => {
    const error = useRoomStore.getState().placementMessage;
    ctx.showNotice(!error, error ?? success);
  };
  const cmd = parseStudioVoiceCommand(spoken, state.preferences.roomType);

  const ensureStudioOpen = () => {
    if (!state.isStudioOpen) state.openStudio();
  };

  const switchStudioTab = (tab: 'ai' | 'catalog' | 'room') => {
    ensureStudioOpen();
    if (ctx.setActiveTab) {
      ctx.setActiveTab(tab);
    } else {
      window.dispatchEvent(new CustomEvent('roomwise:studio-tab', { detail: tab }));
    }
  };

  switch (cmd.type) {
    case 'STOP_LISTENING':
      ctx.stopListening();
      ctx.showNotice(true, 'Voice input turned off');
      break;

    case 'SCROLL': {
      const target =
        cmd.direction === 'top'
          ? 0
          : cmd.direction === 'bottom'
          ? document.body.scrollHeight
          : cmd.direction === 'up'
          ? -450
          : 450;
      if (cmd.direction === 'top' || cmd.direction === 'bottom') {
        window.scrollTo({ top: target, behavior: 'smooth' });
      } else {
        window.scrollBy({ top: target, behavior: 'smooth' });
      }
      ctx.showNotice(true, `Scrolled ${cmd.direction}`);
      break;
    }

    case 'LOGOUT':
      requestConfirm({ kind: 'logout' }, ctx);
      break;

    case 'CLEAR_WORKSPACE':
      requestConfirm({ kind: 'clear-workspace' }, ctx);
      break;

    case 'RESET_ROOM':
      ensureStudioOpen();
      requestConfirm({ kind: 'reset-room' }, ctx);
      break;

    case 'NAVIGATE':
      if (state.isStudioOpen) state.closeStudio();
      ctx.navigate(cmd.path);
      ctx.showNotice(true, `Navigated to ${cmd.label}`);
      break;

    case 'SETTINGS_TAB':
      if (state.isStudioOpen) state.closeStudio();
      if (ctx.pathname === '/settings') {
        window.dispatchEvent(new CustomEvent('roomwise:settings-tab', { detail: cmd.tab }));
      } else {
        (
          window as unknown as { __roomwisePendingSettingsTab?: 'profile' | 'preferences' | 'data' }
        ).__roomwisePendingSettingsTab = cmd.tab;
        ctx.navigate('/settings');
      }
      ctx.showNotice(true, `Opened ${cmd.tab} settings`);
      break;

    case 'SET_DESIGNER_NAME': {
      state.updateSettings({ designerName: cmd.name });
      const auth = useAuthStore.getState();
      if (auth.currentUser) {
        auth.updateProfile({ displayName: cmd.name });
      }
      ctx.showNotice(true, `Updated designer name to "${cmd.name}"`);
      break;
    }

    case 'OPEN_STUDIO': {
      if (cmd.projectQuery) {
        const match = findProjectByQuery(cmd.projectQuery, state.projects, state.activeProjectId);
        if (match) {
          state.loadProject(match.id);
          state.openStudio();
          ctx.showNotice(true, `Opened "${match.name}" in Studio`);
          break;
        }
        ctx.showNotice(false, `No project matching "${cmd.projectQuery}" found`);
        break;
      }
      state.openStudio();
      ctx.showNotice(true, 'Opened Studio');
      break;
    }

    case 'CLOSE_STUDIO':
      if (state.isStudioOpen) {
        state.closeStudio();
        if (typeof window !== 'undefined' && window.location.pathname === '/studio') {
          ctx.navigate('/projects');
        }
        ctx.showNotice(true, 'Closed Studio');
      } else {
        ctx.showNotice(false, 'Studio is already closed');
      }
      break;

    case 'CREATE_ROOM': {
      const preset = getRoomPreset(cmd.roomType);
      const title = cmd.name || `New ${cmd.roomType}`;
      state.saveCurrentProject();
      state.createProject({
        name: title,
        roomType: cmd.roomType,
        width: preset.width,
        length: preset.length,
        height: preset.height,
      });
      state.openStudio();
      ctx.showNotice(true, `Created ${title} (${cmd.roomType})`);
      break;
    }

    case 'OPEN_CREATE_MODAL':
      if (state.isStudioOpen) state.closeStudio();
      dispatchProjectsAction({ type: 'OPEN_CREATE' }, ctx.pathname, ctx.navigate);
      ctx.showNotice(true, 'Opened Create Room modal');
      break;

    case 'OPEN_PROJECT': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      state.loadProject(match.id);
      state.openStudio();
      ctx.showNotice(true, `Opened "${match.name}" in Studio`);
      break;
    }

    case 'VIEW_PROJECT_DETAILS': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      if (state.isStudioOpen) state.closeStudio();
      ctx.navigate(`/projects/${match.id}`);
      ctx.showNotice(true, `Viewing details for "${match.name}"`);
      break;
    }

    case 'DUPLICATE_PROJECT': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      state.duplicateProject(match.id);
      ctx.showNotice(true, `Duplicated "${match.name}"`);
      break;
    }

    case 'DELETE_PROJECT': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      requestConfirm({ kind: 'delete-project', id: match.id, name: match.name }, ctx);
      break;
    }

    case 'RENAME_PROJECT': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      state.renameProject(match.id, cmd.newName);
      ctx.showNotice(true, `Renamed "${match.name}" → "${cmd.newName}"`);
      break;
    }

    case 'TOGGLE_FAVORITE': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      state.toggleFavoriteProject(match.id);
      const isFavNow =
        useRoomStore.getState().projects.find((p) => p.id === match.id)?.isFavorite ?? false;
      ctx.showNotice(
        true,
        `${isFavNow ? 'Added' : 'Removed'} "${match.name}" ${isFavNow ? 'to' : 'from'} favourites`,
      );
      break;
    }

    case 'EXPORT_PROJECT': {
      const match = findProjectByQuery(cmd.query, state.projects, state.activeProjectId);
      if (!match) {
        ctx.showNotice(false, `No project matching "${cmd.query}" found`);
        break;
      }
      const jsonStr = state.exportSelectedProjectsJSON([match.id]);
      const filename = `roomwise-${match.name.toLowerCase().replace(/\s+/g, '-').slice(0, 30)}-${new Date().toISOString().slice(0, 10)}.json`;
      downloadJSON(filename, jsonStr);
      ctx.showNotice(true, `Downloaded "${match.name}" as JSON`);
      break;
    }

    case 'FILTER_PROJECTS':
      if (state.isStudioOpen) state.closeStudio();
      dispatchProjectsAction({ type: 'FILTER', roomType: cmd.roomType }, ctx.pathname, ctx.navigate);
      ctx.showNotice(true, `Showing ${cmd.roomType === 'All' ? 'all rooms' : cmd.roomType}`);
      break;

    case 'SEARCH_PROJECTS':
      if (state.isStudioOpen) state.closeStudio();
      dispatchProjectsAction({ type: 'SEARCH', query: cmd.query }, ctx.pathname, ctx.navigate);
      ctx.showNotice(true, `Searching for "${cmd.query}"`);
      break;

    case 'CLEAR_SEARCH':
      if (state.isStudioOpen) state.closeStudio();
      dispatchProjectsAction({ type: 'SEARCH', query: '' }, ctx.pathname, ctx.navigate);
      ctx.showNotice(true, 'Cleared search');
      break;

    case 'SET_PROJECTS_VIEW':
      if (state.isStudioOpen) state.closeStudio();
      dispatchProjectsAction({ type: 'VIEW', viewMode: cmd.viewMode }, ctx.pathname, ctx.navigate);
      ctx.showNotice(true, `Switched projects to ${cmd.viewMode} view`);
      break;

    case 'EXPORT_BACKUP': {
      const jsonStr = state.exportAllProjectsJSON();
      downloadJSON(`roomwise-backup-${new Date().toISOString().slice(0, 10)}.json`, jsonStr);
      ctx.showNotice(true, 'Downloaded projects JSON backup');
      break;
    }

    case 'UPDATE_SETTINGS':
      state.updateSettings(cmd.partial);
      ctx.showNotice(true, cmd.label);
      break;

    case 'SET_VIEW':
      ensureStudioOpen();
      state.setActiveView(cmd.view);
      ctx.showNotice(true, `Switched to ${cmd.view.toUpperCase()} view`);
      break;

    case 'SET_TAB':
      switchStudioTab(cmd.tab);
      ctx.showNotice(
        true,
        `Opened ${cmd.tab === 'ai' ? 'AI Designer' : cmd.tab === 'catalog' ? 'Catalog' : 'Room Specs'}`,
      );
      break;

    case 'FILTER_CATALOG':
      switchStudioTab('catalog');
      window.dispatchEvent(new CustomEvent('roomwise:studio-catalog', { detail: { category: cmd.category } }));
      ctx.showNotice(true, `Showing ${cmd.category} in catalog`);
      break;

    case 'SEARCH_CATALOG':
      switchStudioTab('catalog');
      window.dispatchEvent(new CustomEvent('roomwise:studio-catalog', { detail: { search: cmd.query } }));
      ctx.showNotice(true, `Searching catalog for "${cmd.query}"`);
      break;

    case 'SELECT_FURNITURE': {
      ensureStudioOpen();
      const q = cmd.query.toLowerCase();
      const match =
        state.furniture.find((f) => f.name.toLowerCase().includes(q)) ??
        state.furniture.find((f) => f.category.toLowerCase().includes(q));
      if (!match) {
        ctx.showNotice(false, `No "${cmd.query}" found in this room`);
        break;
      }
      state.selectFurniture(match.id);
      ctx.showNotice(true, `Selected ${match.name}`);
      break;
    }

    case 'DESELECT_FURNITURE':
      state.selectFurniture(null);
      ctx.showNotice(true, 'Cleared selection');
      break;

    case 'SELECT_NEXT_FURNITURE': {
      ensureStudioOpen();
      if (state.furniture.length === 0) {
        ctx.showNotice(false, 'No furniture in room to select');
        break;
      }
      const curIdx = state.furniture.findIndex((f) => f.id === state.selectedFurnitureId);
      const next = state.furniture[(curIdx + 1) % state.furniture.length];
      state.selectFurniture(next.id);
      ctx.showNotice(true, `Selected ${next.name}`);
      break;
    }

    case 'MOVE_SELECTED': {
      ensureStudioOpen();
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first (or say "Select sofa"), then move it');
        break;
      }
      const halfW = sel.dimensions.width / 2 + 0.06;
      const halfD = sel.dimensions.depth / 2 + 0.06;
      const clampX = (val: number) =>
        Number(Math.max(halfW, Math.min(state.room.width - halfW, val)).toFixed(2));
      const clampZ = (val: number) =>
        Number(Math.max(halfD, Math.min(state.room.length - halfD, val)).toFixed(2));

      let nextX = sel.position.x;
      let nextZ = sel.position.z;

      if (cmd.mode === 'corner' && cmd.corner) {
        nextX = cmd.corner.endsWith('w') ? clampX(halfW) : clampX(state.room.width - halfW);
        nextZ = cmd.corner.startsWith('n') ? clampZ(halfD) : clampZ(state.room.length - halfD);
        state.updateFurniture(sel.id, { position: { x: nextX, z: nextZ } });
        reportPlacement(`Moved ${sel.name} to corner`);
      } else if (cmd.mode === 'wall' && cmd.wall) {
        if (cmd.wall === 'west') nextX = clampX(halfW);
        else if (cmd.wall === 'east') nextX = clampX(state.room.width - halfW);
        else if (cmd.wall === 'north') nextZ = clampZ(halfD);
        else if (cmd.wall === 'south') nextZ = clampZ(state.room.length - halfD);
        state.updateFurniture(sel.id, { position: { x: nextX, z: nextZ } });
        reportPlacement(`Moved ${sel.name} to ${cmd.wall} wall`);
      } else {
        const step = cmd.distance ?? 0.5;
        if (cmd.direction === 'left') nextX = clampX(sel.position.x - step);
        else if (cmd.direction === 'right') nextX = clampX(sel.position.x + step);
        else if (cmd.direction === 'up') nextZ = clampZ(sel.position.z - step);
        else if (cmd.direction === 'down') nextZ = clampZ(sel.position.z + step);
        state.updateFurniture(sel.id, { position: { x: nextX, z: nextZ } });
        reportPlacement(`Moved ${sel.name} ${cmd.direction}`);
      }
      break;
    }

    case 'ROTATE_SELECTED': {
      if (state.isPreviewing) {
        ctx.showNotice(false, 'Apply or discard the preview before editing furniture.');
        break;
      }
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first, then say "Rotate"');
        break;
      }
      const deg = cmd.degrees ?? 45;
      const rad = (deg * Math.PI) / 180;
      const nextRot = (sel.rotationY + rad + Math.PI * 2) % (Math.PI * 2);
      const position = clampPositionToRoom(sel.position.x, sel.position.z, sel.dimensions.width,
        sel.dimensions.depth, nextRot, state.room.width, state.room.length);
      state.updateFurniture(sel.id, {
        rotationY: nextRot,
        ...(!sel.supportId && sel.catalogItemId !== 'wall-print' ? { position } : {}),
        ...(cmd.color ? { color: cmd.color.hex } : {}),
      });
      reportPlacement(`Rotated ${sel.name} ${deg}°${cmd.color ? ' and painted it ' + cmd.color.name : ''}`);
      break;
    }

    case 'DELETE_SELECTED': {
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first, then say "Delete"');
        break;
      }
      state.removeFurniture(sel.id);
      ctx.showNotice(true, `Removed ${sel.name}`);
      break;
    }

    case 'DUPLICATE_SELECTED': {
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first, then say "Duplicate it"');
        break;
      }
      state.addFurnitureFromCatalog(sel.catalogItemId);
      reportPlacement(`Duplicated ${sel.name}`);
      break;
    }

    case 'CENTER_SELECTED': {
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first, then say "Center"');
        break;
      }
      state.updateFurniture(sel.id, {
        position: {
          x: Number((state.room.width / 2).toFixed(2)),
          z: Number((state.room.length / 2).toFixed(2)),
        },
      });
      reportPlacement(`Centered ${sel.name}`);
      break;
    }

    case 'RESIZE_SELECTED': {
      const sel = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      if (!sel) {
        ctx.showNotice(false, 'Select a furniture item first');
        break;
      }
      const scale = Math.max(0.4, 1 + cmd.delta);
      state.updateFurniture(sel.id, {
        dimensions: {
          ...sel.dimensions,
          width: Number(Math.max(0.3, sel.dimensions.width * scale).toFixed(2)),
          depth: Number(Math.max(0.3, sel.dimensions.depth * scale).toFixed(2)),
        },
      });
      reportPlacement(`${cmd.delta > 0 ? 'Enlarged' : 'Shrank'} ${sel.name}`);
      break;
    }

    case 'SET_FURNITURE_COLOR': {
      ensureStudioOpen();
      let target = cmd.targetQuery
        ? state.furniture.find((f) => f.name.toLowerCase().includes(cmd.targetQuery!))
        : undefined;
      if (!target) {
        target = state.furniture.find((f) => f.id === state.selectedFurnitureId);
      }
      if (!target) {
        ctx.showNotice(false, 'Select a furniture item first, then say "Make it sage green"');
        break;
      }
      let nextHex = cmd.colorHex;
      if (!nextHex) {
        const curIdx = FURNITURE_COLOR_CYCLE.findIndex(
          (c) => c.toLowerCase() === (target!.color ?? '').toLowerCase(),
        );
        nextHex = FURNITURE_COLOR_CYCLE[(curIdx + 1) % FURNITURE_COLOR_CYCLE.length];
      }
      state.selectFurniture(target.id);
      state.updateFurniture(target.id, { color: nextHex });
      ctx.showNotice(
        true,
        `Changed ${target.name} color${cmd.colorName ? ` to ${cmd.colorName}` : ''}`,
      );
      break;
    }

    case 'SET_WALL_COLOR': {
      ensureStudioOpen();
      const curHex = (cmd.wall ? state.room.wallColors?.[cmd.wall] : state.room.wallColor) ?? '';
      const nextHex =
        cmd.colorHex ??
        SURFACE_COLOR_CYCLE[
          (SURFACE_COLOR_CYCLE.findIndex((c) => c.toLowerCase() === curHex.toLowerCase()) + 1) %
            SURFACE_COLOR_CYCLE.length
        ];
      if (cmd.wall) {
        state.setRoomDimensions({
          wallColors: { ...state.room.wallColors, [cmd.wall]: nextHex },
        });
        ctx.showNotice(true, `Changed ${cmd.wall} wall color${cmd.colorName ? ` to ${cmd.colorName}` : ''}`);
      } else {
        state.setRoomDimensions({ wallColor: nextHex, wallColors: undefined });
        ctx.showNotice(true, `Changed wall color${cmd.colorName ? ` to ${cmd.colorName}` : ''}`);
      }
      break;
    }

    case 'SET_FLOOR_COLOR': {
      ensureStudioOpen();
      const curHex = state.room.floorColor ?? '';
      const nextHex =
        cmd.colorHex ??
        SURFACE_COLOR_CYCLE[
          (SURFACE_COLOR_CYCLE.findIndex((c) => c.toLowerCase() === curHex.toLowerCase()) + 1) %
            SURFACE_COLOR_CYCLE.length
        ];
      state.setRoomDimensions({ floorColor: nextHex });
      ctx.showNotice(true, `Changed floor color${cmd.colorName ? ` to ${cmd.colorName}` : ''}`);
      break;
    }

    case 'SET_WALL_TEXTURE':
      ensureStudioOpen();
      state.setRoomDimensions({ wallTexture: cmd.texture });
      ctx.showNotice(true, `Changed wall texture to ${cmd.texture}`);
      break;

    case 'SET_FLOOR_MATERIAL':
      ensureStudioOpen();
      state.setRoomDimensions({ floorMaterial: cmd.material });
      ctx.showNotice(true, `Changed floor material to ${cmd.material}`);
      break;

    case 'SET_ROOM_SIZE': {
      ensureStudioOpen();
      const nextW = cmd.width ? Math.max(2.5, Math.min(15, cmd.width)) : state.room.width;
      const nextL = cmd.length ? Math.max(2.5, Math.min(15, cmd.length)) : state.room.length;
      const nextH = cmd.height ? Math.max(2.2, Math.min(5, cmd.height)) : state.room.height;
      state.setRoomDimensions({ width: nextW, length: nextL, height: nextH });
      ctx.showNotice(true, `Room size: ${nextW}m × ${nextL}m × ${nextH}m`);
      break;
    }

    case 'ADD_FURNITURE':
      ensureStudioOpen();
      switchStudioTab('ai');
      state.setPreferences({ brief: spoken });
      void state.requestAIDesign('enhance');
      ctx.showNotice(true, 'Preparing your furniture preview');
      break;

    case 'ADD_OPENING': {
      ensureStudioOpen();
      const wall = cmd.wall ?? 'north';
      const wallLen = wall === 'north' || wall === 'south' ? state.room.width : state.room.length;
      state.addOpening({
        type: cmd.openingType,
        wall,
        offsetFromCorner: Number((wallLen * 0.35).toFixed(1)),
        width: cmd.openingType === 'window' ? 1.4 : cmd.openingType === 'archway' ? 1.2 : 0.9,
      });
      ctx.showNotice(true, `Added ${cmd.openingType} on ${wall} wall`);
      break;
    }

    case 'REMOVE_OPENING': {
      ensureStudioOpen();
      const matching = cmd.openingType
        ? state.openings.filter((o) => o.type === cmd.openingType)
        : state.openings;
      if (matching.length === 0) {
        ctx.showNotice(false, `No ${cmd.openingType ?? 'openings'} to remove`);
        break;
      }
      if (cmd.openingType) {
        state.removeOpening(matching[matching.length - 1].id);
        ctx.showNotice(true, `Removed ${cmd.openingType}`);
      } else {
        matching.forEach((o) => state.removeOpening(o.id));
        ctx.showNotice(true, 'Cleared all doors & windows');
      }
      break;
    }

    case 'APPLY_THEME': {
      ensureStudioOpen();
      let theme = cmd.theme;
      if (!theme) {
        const curIdx = STUDIO_THEME_PRESETS.findIndex(
          (t) => t.name.toLowerCase() === state.preferences.style.toLowerCase(),
        );
        theme = STUDIO_THEME_PRESETS[(curIdx + 1) % STUDIO_THEME_PRESETS.length];
      }
      state.setPreferences({ style: theme.name });
      state.setRoomDimensions({
        wallColor: theme.wallColor,
        wallColors: undefined,
        wallTexture: theme.wallTexture,
        floorColor: theme.floorColor,
        floorMaterial: theme.floorMaterial,
      });
      ctx.showNotice(true, `Applied ${theme.name} theme`);
      break;
    }

    case 'SAVE_PROJECT':
      state.saveCurrentProject();
      ctx.showNotice(true, 'Project saved');
      break;

    case 'SAVE_AS_NEW_PROJECT':
      ensureStudioOpen();
      state.saveAsNewProject();
      ctx.showNotice(true, 'Saved as new project copy');
      break;

    case 'AI_ACTION': {
      switchStudioTab('ai');
      if (cmd.action === 'apply') {
        if (state.proposedDesign) {
          state.applyProposedDesign();
          ctx.showNotice(true, 'Applied AI design to room');
        } else {
          ctx.showNotice(false, 'No AI design proposal to apply yet');
        }
        break;
      }
      if (cmd.action === 'discard') {
        if (state.proposedDesign) {
          state.discardProposedDesign();
          ctx.showNotice(true, 'Discarded AI proposal');
        } else {
          ctx.showNotice(false, 'No AI proposal to discard');
        }
        break;
      }
      window.dispatchEvent(new CustomEvent('roomwise:ai-action', { detail: cmd.action }));
      const labels: Record<string, string> = {
        generate: 'Generating AI design…',
        suggest: 'Analyzing room for suggestions…',
        mode_generate: 'Switched AI to Generate mode',
        mode_suggest: 'Switched AI to Suggest mode',
        mode_enhance: 'Set AI mode to Enhance Existing',
        mode_replace: 'Set AI mode to Replace Layout',
        read: 'Reading AI feedback aloud',
        stop_read: 'Stopped reading aloud',
      };
      ctx.showNotice(true, labels[cmd.action] ?? 'Executed AI action');
      break;
    }

    case 'SET_AI_BRIEF':
      switchStudioTab('ai');
      state.setPreferences({ brief: cmd.brief });
      ctx.showNotice(true, `Updated design brief`);
      break;

    case 'SET_AI_BUDGET':
      switchStudioTab('ai');
      state.setPreferences({ budget: cmd.budget });
      ctx.showNotice(true, `Set budget to ${cmd.budget}`);
      break;

    case 'UNDO':
      if (state.previousFurniture) {
        state.undoApplyDesign();
        ctx.showNotice(true, 'Reverted last AI layout');
      } else {
        ctx.showNotice(false, 'Nothing to undo');
      }
      break;

    case 'UNKNOWN':
      ctx.showNotice(
        false,
        `Heard "${cmd.raw}" — try "Add chair", "Move to left wall", or "Change wall color to sage"`,
      );
      break;
  }
}
