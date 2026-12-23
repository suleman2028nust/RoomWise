'use client';

import BudgetFields from '@/components/studio/BudgetFields';
import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import RoomViewport from './RoomViewport';
import CatalogGrid from './CatalogGrid';
import AIDesignerPanel from './AIDesignerPanel';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { collection } from '@/data/collection';
import ThemeSwitch from '../ThemeSwitch';
import { ROOM_CATEGORIES, getRoomPreset, suggestRoomName } from '@/data/roomPresets';
import { formatLength, formatArea } from '@/lib/units';
import { lookupItem } from '../../../../backend/src/catalogLookup';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { STUDIO_THEME_PRESETS } from '@/lib/voiceCommands';
import { executeVoiceCommandAction } from '@/lib/voiceExecutor';
import { OpeningType, WallOrientation, WallTextureType, FloorMaterialType } from '@/types/roomwise';
import {
  Sparkles,
  Layers,
  Settings2,
  X,
  Plus,
  Trash2,
  Check,
  HelpCircle,
  Save,
  CheckCircle2,
  ChevronDown,
  Copy,
  FolderOpen,
  Search,
  Mic,
  MicOff,
} from 'lucide-react';

const featured = ['sofa-3seat-01','sofa-lshape-01','bed-queen-01','bed-king-01','armchair-01','spindle-lounge-chair'];
const catalog = [
  ...featured.flatMap(id => FURNITURE_CATALOG.filter(item => item.id === id)),
  ...FURNITURE_CATALOG.filter(item => !featured.includes(item.id)),
];
const categories = ['all','new','sofa','bed','seating','storage','table','kitchen','bath','lighting','decor'];

export default function RoomWiseStudio() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    isStudioOpen,
    closeStudio,
    activeProjectId,
    activeProjectName,
    projects,
    loadProject,
    createProject,
    saveAsNewProject,
    renameProject,
    saveCurrentProject,
    room,
    setRoomDimensions,
    preferences,
    setPreferences,
    openings,
    addOpening,
    updateOpening,
    removeOpening,
    backendOnline,
    backendProvider,
    isPreviewing,
    furniture,
    resetProject,
    settings,
  } = useRoomStore();

  const total = furniture.reduce((sum, item) => sum + (item.price ?? 0), 0);
  const unpriced = furniture.filter(item => item.price == null).length;
  const currency = preferences.currency || settings.defaultCurrency || 'USD';
  const balance = preferences.budget == null ? null : preferences.budget - total;

  const [activeTab, setActiveTab] = useState<'ai' | 'catalog' | 'room'>('ai');
  const [catalogCategory, setCatalogCategory] = useState<string>('all');
  const [isOpeningModalOpen, setIsOpeningModalOpen] = useState(false);
  const [newOpeningType, setNewOpeningType] = useState<OpeningType>('door');
  const [newOpeningWall, setNewOpeningWall] = useState<WallOrientation>('south');
  const [newOpeningOffset, setNewOpeningOffset] = useState<number>(1.0);
  const [newOpeningWidth, setNewOpeningWidth] = useState<number>(0.9);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(activeProjectName);
  const [savedBanner, setSavedBanner] = useState(false);
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isNewInteriorOpen, setIsNewInteriorOpen] = useState(false);
  const [selectedColorWall, setSelectedColorWall] = useState<'all' | WallOrientation>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [newInteriorName, setNewInteriorName] = useState('');
  const [newInteriorType, setNewInteriorType] = useState('Living room');
  const suggestedName = suggestRoomName(newInteriorType, projects);
  const [budgetDraft, setBudgetDraft] = useState<{ budget?: number; currency?: string }>(() => ({ currency: useRoomStore.getState().settings.defaultCurrency }));
  const [newInteriorWidth, setNewInteriorWidth] = useState(5.5);
  const [newInteriorLength, setNewInteriorLength] = useState(6.0);
  const [newInteriorHeight, setNewInteriorHeight] = useState(2.8);
  const [voiceFeedback, setVoiceFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showVoiceHelp, setShowVoiceHelp] = useState(false);

  const showVoiceNotice = (ok: boolean, text: string) => {
    setVoiceFeedback({ ok, text });
    setTimeout(() => {
      setVoiceFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  function runCommand(spoken: string) {
    executeVoiceCommandAction(spoken, {
      pathname, navigate: path => router.push(path), showNotice: showVoiceNotice,
      stopListening: () => studioVoice.stopListening(), setActiveTab,
    });
  }
  const studioVoice = useSpeechRecognition({ persistent: true, onFinalResult: runCommand });

  // Turn off Studio voice automatically when Studio closes
  useEffect(() => {
    if (!isStudioOpen) {
      studioVoice.stopListening();

    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudioOpen]);

  const interiorNameVoice = useSpeechRecognition({
    onFinalResult: (spoken) => setNewInteriorName(spoken),
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const tab = (e as CustomEvent<'ai' | 'catalog' | 'room'>).detail;
      if (tab) setActiveTab(tab);
    };
    window.addEventListener('roomwise:studio-tab', handler);
    return () => window.removeEventListener('roomwise:studio-tab', handler);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ category?: string; search?: string }>).detail;
      if (!detail) return;
      if (detail.category !== undefined) setCatalogCategory(detail.category);
      if (detail.search !== undefined) setCatalogSearch(detail.search);
    };
    window.addEventListener('roomwise:studio-catalog', handler);
    return () => window.removeEventListener('roomwise:studio-catalog', handler);
  }, []);

  if (!isStudioOpen) {
    if (showVoiceHelp) setShowVoiceHelp(false);
    return null;
  }

  const searchTerm = catalogSearch.trim().toLowerCase();
  const matchedItem = searchTerm && lookupItem(searchTerm, preferences.roomType, FURNITURE_CATALOG)?.id;
  const filteredCatalog = catalog.filter((c) => {
    const matchesCategory = catalogCategory === 'all' || c.category === catalogCategory ||
      (catalogCategory === 'new' && collection.includes(c)) ||
      (catalogCategory === 'sofa' && c.id.startsWith('sofa-'));
    if (!matchesCategory) return false;
    if (!searchTerm) return true;
    return (
      c.id === matchedItem ||
      c.name.toLowerCase().includes(searchTerm) ||
      c.category.toLowerCase().includes(searchTerm) ||
      c.id.toLowerCase().includes(searchTerm)
    );
  });

  const handleAddOpeningSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addOpening({
      type: newOpeningType,
      wall: newOpeningWall,
      offsetFromCorner: Number(newOpeningOffset),
      width: Number(newOpeningWidth),
    });
    setIsOpeningModalOpen(false);
  };

  const handleTitleSubmit = () => {
    if (titleInput.trim()) {
      renameProject(activeProjectId, titleInput.trim());
    }
    setIsEditingTitle(false);
  };

  const handleManualSave = () => {
    saveCurrentProject();
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleClose = () => {
    closeStudio();
    // If opened from /studio route, navigate to projects instead of showing blank fallback
    if (typeof window !== 'undefined' && window.location.pathname === '/studio') {
      router.push('/projects');
    }
  };

  const handleSaveAsNew = () => {
    saveAsNewProject();
    setIsProjectMenuOpen(false);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleCreateNewInterior = (e: React.FormEvent) => {
    e.preventDefault();

    saveCurrentProject();
    createProject({
      name: newInteriorName.trim() || suggestedName,
      roomType: newInteriorType,
      ...budgetDraft,
      width: Number(newInteriorWidth),
      length: Number(newInteriorLength),
      height: Number(newInteriorHeight),
    });
    setIsNewInteriorOpen(false);
    setIsProjectMenuOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="RoomWise Studio - AI Interior Planner"
      className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink select-none overflow-hidden"
    >
      {/* Studio Header Bar */}
      <header className="relative z-40 h-16 px-2 sm:px-6 border-b border-ink/10 bg-canvas flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 lg:gap-3 max-lg:[&>span]:hidden min-w-0">
          <span className="font-display font-medium text-2xl tracking-tight leading-none text-ink">
            RoomWise
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C]" />

          {/* Project Title with inline rename & saved interiors switcher */}
          <div className="relative flex items-center gap-1 min-w-0">
            {isEditingTitle ? (
              <input
                type="text"
                value={titleInput}
                autoFocus
                onChange={(e) => setTitleInput(e.target.value)}
                onBlur={handleTitleSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleTitleSubmit();
                  if (e.key === 'Escape') setIsEditingTitle(false);
                }}
                className="bg-surface border border-ink/20 rounded px-2 py-0.5 text-xs font-semibold text-ink focus:outline-none focus:ring-1 focus:ring-[#B5744C]"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTitleInput(activeProjectName);
                  setIsEditingTitle(true);
                }}
                className="font-sans text-xs tracking-wider uppercase text-olive font-semibold hover:underline cursor-pointer flex items-center gap-1.5 min-w-0 max-w-44"
                title="Click to rename project"
              >
                <span className="truncate">{activeProjectName}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsProjectMenuOpen((prev) => !prev)}
              className="p-1 rounded-full hover:bg-ink/5 text-muted hover:text-ink cursor-pointer transition-colors flex items-center gap-1 text-[11px] font-medium"
              title="Switch or create interiors"
              aria-expanded={isProjectMenuOpen}
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span className="hidden xl:inline text-[11px] text-muted">
                ({projects.length})
              </span>
            </button>

            {isProjectMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProjectMenuOpen(false)}
                />
                <div className="fixed left-3 top-16 sm:absolute sm:left-0 sm:top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5rem)] flex flex-col bg-canvas border border-ink/15 rounded-2xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-ink/10 flex items-center justify-between bg-inset">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-olive flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5" />
                      Saved Interiors ({projects.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewInteriorName('');
                        setIsNewInteriorOpen(true);
                        setIsProjectMenuOpen(false);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-solid text-[#F4F1EA] hover:bg-[#B5744C] transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New</span>
                    </button>
                  </div>

                  <div className="min-h-0 max-h-60 overflow-y-auto divide-y divide-ink/5">
                    {projects.map((p) => {
                      const isActive = p.id === activeProjectId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            if (!isActive) {
                              loadProject(p.id);
                            }
                            setIsProjectMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isActive ? 'bg-[#B5744C]/10' : 'hover:bg-ink/5'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink truncate flex items-center gap-1.5">
                              <span>{p.name}</span>
                            </div>
                            <div className="text-[11px] text-muted font-mono">
                              {p.room.width}m × {p.room.length}m · {p.furniture.length} items
                            </div>
                          </div>
                          {isActive && <Check className="w-3.5 h-3.5 text-clay shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-2 border-t border-ink/10 bg-inset/60">
                    <button
                      type="button"
                      onClick={handleSaveAsNew}
                      className="w-full py-2 px-3 rounded-xl bg-surface border border-ink/10 hover:border-[#B5744C] text-xs font-medium text-ink flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5 text-olive" />
                      <span>Save Current as New Interior</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Backend Health Indicator */}
          <div
            className={`hidden sm:flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
              backendOnline
                ? 'bg-status-emerald-50 border-emerald-200 text-status-emerald-800'
                : 'bg-status-amber-50 border-amber-200 text-status-amber-800'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                backendOnline ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
              }`}
            />
            <span className="text-[11px] font-medium">
              {backendOnline
                ? backendProvider === 'groq'
                  ? 'Groq AI Ready'
                  : 'AI Engine Ready'
                : 'Local AI Engine'}
            </span>
          </div>
        </div>

        {/* Center: Quick Room Summary */}
        <div className="hidden md:flex items-center gap-2 text-xs text-muted font-mono bg-ink/5 px-3 py-1.5 rounded-full border border-ink/10">
          <span>
            {formatLength(room.width, settings.units)} × {formatLength(room.length, settings.units)} ×{' '}
            {formatLength(room.height, settings.units)}
          </span>
          <span>·</span>
          <span>{formatArea(room.width * room.length, settings.units)}</span>
        </div>

        {/* Right Actions: Voice Command, New Interior, Save, Reset & Exit */}
        <div className="flex items-center gap-1 lg:gap-2.5 shrink-0">
          <ThemeSwitch />
          {/* Voice Command Trigger + Help */}
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => {
                setShowVoiceHelp(false);
                studioVoice.toggleListening();
              }}
              disabled={!studioVoice.isSupported}
              title={
                !studioVoice.isSupported
                  ? 'Open RoomWise on localhost in a browser with microphone support'
                  : studioVoice.isListening
                  ? 'Stop voice command'
                  : 'Voice command (e.g. "Add lamp", "Switch to 2D", "Rotate")'
              }
              className={`text-xs font-medium px-3 py-1.5 rounded-full border flex items-center gap-1.5 transition-all shadow-2xs ${
                !studioVoice.isSupported
                  ? 'opacity-45 cursor-not-allowed bg-surface border-ink/10 text-muted'
                  : studioVoice.isListening
                  ? 'bg-[#B5744C] text-white border-[#B5744C] cursor-pointer'
                  : 'bg-surface border-ink/15 text-ink hover:border-[#B5744C] cursor-pointer'
              }`}
            >
              {studioVoice.isListening ? (
                <>
                  <MicOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Listening…</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-clay" />
                  <span className="hidden sm:inline">Voice</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceHelp((v) => !v)}
              className="ml-1 w-6 h-6 rounded-full text-muted hover:text-ink hover:bg-ink/5 flex items-center justify-center cursor-pointer"
              title="Supported voice commands"
              aria-label="Supported voice commands"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            {showVoiceHelp && (
              <div className="absolute right-0 top-11 z-50 w-72 bg-solid text-[#F4F1EA] rounded-2xl p-4 shadow-2xl border border-white/10 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#DEC8A8] uppercase tracking-wider text-[11px]">
                    Voice Commands
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVoiceHelp(false)}
                    className="text-white/60 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ul className="space-y-1.5 text-[11px] text-white/85 m-0 p-0 list-none">
                  <li><span className="text-[#DEC8A8] font-mono">“Add chair / curtains / lamp / sofa”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Select sofa”</span> / <span className="text-[#DEC8A8] font-mono">“Move to left wall”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Move left / right / up / down”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Rotate / Center / Delete / Duplicate it”</span></li>
                  <li>Select furniture, then say <span className="text-[#DEC8A8]">“Make this dark brown and rotate it 90 degrees”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Change wall color to sage green”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Change theme”</span> / <span className="text-[#DEC8A8] font-mono">“Apply Japandi”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Switch to 2D / 3D”</span> / <span className="text-[#DEC8A8] font-mono">“Save project”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Open / Duplicate / Delete [name]”</span></li>
                  <li><span className="text-[#DEC8A8] font-mono">“Stop listening”</span> — turn mic off</li>
                </ul>
                <form className="flex gap-1" onSubmit={event=>{
                  event.preventDefault();
                  const command = String(new FormData(event.currentTarget).get('command')).trim();
                  if (command) { runCommand(command); setShowVoiceHelp(false); }
                }}>
                  <input name="command" aria-label="Studio command" placeholder="Type a command" className="min-w-0 flex-1 rounded-lg bg-surface px-2 py-2 text-ink"/>
                  <button className="rounded-lg bg-[#DEC8A8] px-3 text-ink">Run</button>
                </form>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setNewInteriorName('');
              setIsNewInteriorOpen(true);
            }}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-solid text-[#F4F1EA] hover:bg-[#B5744C] flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
            title="Create a new interior without losing this one"
          >
            <Plus className="w-3.5 h-3.5 text-[#DEC8A8]" />
            <span className="hidden sm:inline">New Interior</span>
          </button>

          <button
            type="button"
            onClick={handleManualSave}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-surface border border-ink/10 text-ink hover:bg-ink/5 flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
            title="Save Project"
          >
            {savedBanner ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-status-emerald-600" />
                <span className="text-status-emerald-700 font-semibold">Saved</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 text-olive" />
                <span className="hidden sm:inline">Save</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={resetProject}
            className="text-xs text-muted hover:text-ink px-3 py-1.5 rounded-full hover:bg-ink/5 transition-colors cursor-pointer hidden sm:block"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close studio"
            className="w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center hover:bg-ink/5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#B5744C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Studio Body: Viewport + Inspector Sidebar */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Live Voice Status & Feedback Pill */}
        {(studioVoice.isListening || studioVoice.error || voiceFeedback) && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
            <div
              className={`px-4 py-2 rounded-full shadow-xl border text-xs font-sans flex items-center gap-2 backdrop-blur-md ${
                studioVoice.error || voiceFeedback?.ok === false
                  ? 'bg-red-950/90 text-red-100 border-red-400/30'
                  : 'bg-[#161513]/90 text-[#F4F1EA] border-white/15'
              }`}
            >
              <Mic className={`w-3.5 h-3.5 text-clay ${studioVoice.isListening && !settings.reducedMotion ? 'animate-pulse' : ''}`} />
              <span>
                {studioVoice.isListening && studioVoice.interimTranscript
                  ? `“${studioVoice.interimTranscript}…”`
                  : studioVoice.error || (studioVoice.phase && studioVoice.phase !== 'listening')
                  ? studioVoice.error || studioVoice.status
                  : voiceFeedback
                  ? voiceFeedback.text
                  : studioVoice.isListening
                  ? studioVoice.status ?? 'Listening for a command…'
                  : studioVoice.error}
              </span>
            </div>
          </div>
        )}

        {/* Left: Interactive 2D & 3D Room Viewport with Drag & Drop */}
        <main className="isolate relative min-h-[42vh] lg:min-h-0 flex-1 p-2 sm:p-5 overflow-hidden flex flex-col">
          <RoomViewport className="w-full h-full" />
        </main>

        {/* Right: Sidebar Panel */}
        <aside className="max-h-[49vh] lg:max-h-none w-full lg:w-[440px] xl:w-[480px] border-t lg:border-t-0 lg:border-l border-ink/10 bg-inset flex flex-col shrink-0 overflow-hidden shadow-2xl">
          {/* Navigation Tabs */}
          <div className="flex border-b border-ink/10 bg-canvas px-4 pt-2 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`flex-1 py-3 px-2 rounded-t-xl text-xs font-sans font-semibold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'ai'
                  ? 'bg-inset text-ink border-t-2 border-[#B5744C]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-clay" />
              <span>AI Designer</span>
              {isPreviewing && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C] animate-pulse" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`flex-1 py-3 px-2 rounded-t-xl text-xs font-sans font-semibold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'catalog'
                  ? 'bg-inset text-ink border-t-2 border-[#B5744C]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-olive" />
              <span>Catalog</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('room')}
              className={`flex-1 py-3 px-2 rounded-t-xl text-xs font-sans font-semibold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'room'
                  ? 'bg-inset text-ink border-t-2 border-[#B5744C]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Room Specs</span>
            </button>
          </div>

          <output aria-label="Room furniture cost" aria-live="polite" aria-atomic="true"
            className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-ink/10 bg-surface/70 px-5 py-2.5 text-xs tabular-nums">
            <span className="flex items-baseline gap-2">
              <span className="font-medium text-muted">{isPreviewing ? 'Current room' : 'Room total'}</span>
              <strong className="text-sm text-ink">{currency} {total.toLocaleString('en-US')}</strong>
            </span>
            <span className="text-muted">
              {unpriced > 0 ? `${unpriced} unpriced` : balance === null
                ? `${furniture.length} ${furniture.length === 1 ? 'item' : 'items'}`
                : <span className={balance < 0 ? 'font-semibold text-status-red-600' : 'text-olive'}>
                    {currency} {Math.abs(balance).toLocaleString('en-US')} {balance < 0 ? 'over budget' : 'left'}
                  </span>}
            </span>
          </output>

          {/* Tab Content Container */}
          <div className="flex-1 p-5 overflow-y-auto">
            {/* Tab 1: AI Designer */}
            {activeTab === 'ai' && <AIDesignerPanel key={activeProjectId} />}

            {/* Tab 2: Furniture Catalog */}
            {activeTab === 'catalog' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-medium text-lg m-0">Furniture Catalog</h3>
                  <span className="text-xs text-olive font-medium font-mono">
                    {filteredCatalog.length} {filteredCatalog.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={catalogSearch}
                    aria-label="Search furniture"
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search sofa, kitchen, vanity, mirror..."
                    className="w-full bg-surface/80 border border-ink/15 rounded-xl pl-8 pr-8 py-2 text-xs text-ink placeholder:text-muted/55 focus:outline-none focus:border-[#B5744C] transition-colors"
                  />
                  {catalogSearch && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted/60 hover:text-ink cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatalogCategory(cat)}
                      aria-pressed={catalogCategory === cat}
                      className={`text-xs capitalize px-3 py-1.5 rounded-full border transition-all shrink-0 cursor-pointer ${
                        catalogCategory === cat
                          ? 'bg-solid text-[#F4F1EA] border-ink'
                          : 'bg-surface/60 text-ink border-ink/15 hover:border-ink/30'
                      }`}
                    >
                      {['sofa','bed','table'].includes(cat) ? cat + 's' : cat}
                    </button>
                  ))}
                </div>

                {isPreviewing && (
                  <p className="text-xs rounded-xl bg-surface p-3">
                    <button type="button" className="underline font-semibold cursor-pointer" onClick={() => setActiveTab('ai')}>Apply or discard the AI preview</button> before placing furniture.
                  </p>
                )}
                <CatalogGrid items={filteredCatalog} />
              </div>
            )}

            {/* Tab 3: Room Specs */}
            {activeTab === 'room' && (
              <div className="space-y-6">
                {/* Room Type & Theme (Immediate Preview + AI Sync) */}
                <div className="space-y-3 bg-surface/70 p-4 rounded-xl border border-ink/10">
                  <div>
                    <h3 className="font-display font-medium text-base m-0 mb-0.5">Room Type & Theme</h3>
                    <p className="text-[11px] text-muted m-0">
                      Selecting a theme immediately updates wall & floor finishes (keeps your furniture).
                    </p>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-olive mb-1.5">
                      Room Type
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ROOM_CATEGORIES.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            const preset = getRoomPreset(t);
                            setPreferences({ roomType: t });
                            setRoomDimensions({ width: preset.width, length: preset.length, height: preset.height });
                          }}
                          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-medium text-left border cursor-pointer transition-all truncate ${
                            preferences.roomType === t
                              ? 'bg-solid text-[#F4F1EA] border-ink'
                              : 'bg-surface text-ink border-ink/15 hover:border-ink/35'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-olive mb-1.5">
                      Interior Theme
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {STUDIO_THEME_PRESETS.map((theme) => (
                        <button
                          key={theme.name}
                          type="button"
                          onClick={() => {
                            setPreferences({ style: theme.name });
                            setRoomDimensions({
                              wallColor: theme.wallColor,
                              wallColors: undefined,
                              wallTexture: theme.wallTexture,
                              floorColor: theme.floorColor,
                              floorMaterial: theme.floorMaterial,
                            });
                          }}
                          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-medium text-left border cursor-pointer transition-all flex items-center gap-1.5 truncate ${
                            preferences.style === theme.name
                              ? 'bg-solid text-[#F4F1EA] border-ink'
                              : 'bg-surface text-ink border-ink/15 hover:border-ink/35'
                          }`}
                        >
                          <span className="flex items-center -space-x-1 shrink-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-ink/20"
                              style={{ backgroundColor: theme.wallColor }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-ink/20"
                              style={{ backgroundColor: theme.floorColor }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-ink/20"
                              style={{ backgroundColor: theme.accentColor }}
                            />
                          </span>
                          <span className="truncate">{theme.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-display font-medium text-lg m-0 mb-1">Room Dimensions</h3>
                  <p className="text-xs text-muted m-0">
                    Set room boundary dimensions in metres (South-West floor origin). Drag furniture on floorplan to reposition.
                  </p>
                </div>

                {/* Dimension Inputs */}
                <div className="space-y-3 bg-surface/70 p-4 rounded-xl border border-ink/10">
                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>Width (x-axis, East-West)</span>
                      <span className="font-mono">{room.width} m</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={0.1}
                      value={room.width}
                      onChange={(e) => setRoomDimensions({ width: Number(e.target.value) })}
                      className="w-full accent-ink cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>Length (z-axis, North-South)</span>
                      <span className="font-mono">{room.length} m</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={0.1}
                      value={room.length}
                      onChange={(e) => setRoomDimensions({ length: Number(e.target.value) })}
                      className="w-full accent-ink cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span>Ceiling Height</span>
                      <span className="font-mono">{room.height} m</span>
                    </div>
                    <input
                      type="range"
                      min={2.2}
                      max={4.5}
                      step={0.1}
                      value={room.height}
                      onChange={(e) => setRoomDimensions({ height: Number(e.target.value) })}
                      className="w-full accent-ink cursor-pointer"
                    />
                  </div>
                </div>

                {/* Room Colors */}
                <div className="space-y-3 pb-4 border-b border-ink/10">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-olive m-0">
                      Room Colors
                    </h4>
                    {(room.wallColor || room.wallColors || room.floorColor) && (
                      <button
                        type="button"
                        onClick={() =>
                          setRoomDimensions({
                            wallColor: undefined,
                            wallColors: undefined,
                            floorColor: undefined,
                          })
                        }
                        className="text-[11px] text-clay hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Wall Color */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted font-medium">Walls</span>
                      <div className="flex items-center gap-1">
                        {(['all', 'north', 'south', 'west', 'east'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setSelectedColorWall(w)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer transition-colors ${
                              selectedColorWall === w
                                ? 'bg-solid text-[#F4F1EA]'
                                : 'bg-ink/5 text-muted hover:bg-ink/15'
                            }`}
                            title={w === 'all' ? 'All walls' : `${w} wall`}
                          >
                            {w === 'all' ? 'All' : w.charAt(0)}
                          </button>
                        ))}
                      </div>
                    </div>
                    {(() => {
                      const activeWallHex =
                        selectedColorWall === 'all'
                          ? room.wallColor || '#E9DFD0'
                          : room.wallColors?.[selectedColorWall] || room.wallColor || '#E9DFD0';
                      const applyWallHex = (hex: string) => {
                        if (selectedColorWall === 'all') {
                          setRoomDimensions({ wallColor: hex, wallColors: undefined });
                        } else {
                          setRoomDimensions({
                            wallColors: { ...(room.wallColors || {}), [selectedColorWall]: hex },
                          });
                        }
                      };
                      return (
                        <div className="flex items-center gap-2 flex-wrap">
                          {['#E9DFD0', '#F4F1EA', '#D8CFC2', '#C9D1C8', '#C6D4DF', '#DFC7B8', '#3B3834'].map((hex) => (
                            <button
                              key={`wall-${hex}`}
                              type="button"
                              onClick={() => applyWallHex(hex)}
                              className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                                activeWallHex === hex
                                  ? 'border-ink scale-110'
                                  : 'border-ink/15'
                              }`}
                              style={{ backgroundColor: hex }}
                              title={`Wall color ${hex}`}
                            />
                          ))}
                          <label
                            className="w-6 h-6 rounded-full border border-ink/25 bg-gradient-to-tr from-[#B5744C] via-[#DEC8A8] to-[#596034] cursor-pointer flex items-center justify-center overflow-hidden hover:scale-110 transition-transform"
                            title="Custom wall color"
                          >
                            <input
                              type="color"
                              value={activeWallHex}
                              onChange={(e) => applyWallHex(e.target.value)}
                              className="opacity-0 w-0 h-0"
                            />
                          </label>
                        </div>
                      );
                    })()}
                    {/* Wallpaper / Wall Texture */}
                    <div className="pt-1.5">
                      <span className="text-[11px] text-muted block mb-1">Wallpaper / Texture</span>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['solid', 'Paint'],
                            ['slats', 'Wood Slats'],
                            ['wainscoting', 'Wainscoting'],
                            ['geometric', 'Geometric'],
                            ['botanical', 'Botanical'],
                            ['brick', 'Brick'],
                          ] as Array<[WallTextureType, string]>
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setRoomDimensions({ wallTexture: val })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                              (room.wallTexture || 'solid') === val
                                ? 'bg-solid text-[#F4F1EA] border-ink'
                                : 'bg-surface text-muted border-ink/15 hover:border-ink/35'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Floor Color */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted font-medium">Floor</span>
                      <span className="font-mono text-[11px] text-olive">
                        {room.floorColor || '#E8DFC8'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {['#E8DFC8', '#D9C4A5', '#B99873', '#8C6D4F', '#D4D0C8', '#A8A39A', '#564E46'].map((hex) => (
                        <button
                          key={`floor-${hex}`}
                          type="button"
                          onClick={() => setRoomDimensions({ floorColor: hex })}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform hover:scale-110 ${
                            (room.floorColor || '#E8DFC8') === hex
                              ? 'border-ink scale-110'
                              : 'border-ink/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={`Floor color ${hex}`}
                        />
                      ))}
                      <label
                        className="w-6 h-6 rounded-full border border-ink/25 bg-gradient-to-tr from-[#8C6D4F] via-[#E8DFC8] to-[#564E46] cursor-pointer flex items-center justify-center overflow-hidden hover:scale-110 transition-transform"
                        title="Custom floor color"
                      >
                        <input
                          type="color"
                          value={room.floorColor || '#E8DFC8'}
                          onChange={(e) => setRoomDimensions({ floorColor: e.target.value })}
                          className="opacity-0 w-0 h-0"
                        />
                      </label>
                    </div>

                    {/* Flooring Material */}
                    <div className="pt-1.5">
                      <span className="text-[11px] text-muted block mb-1">Flooring Material</span>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['solid', 'Smooth'],
                            ['hardwood', 'Hardwood'],
                            ['herringbone', 'Herringbone'],
                            ['tile', 'Tile Grid'],
                            ['terrazzo', 'Terrazzo'],
                            ['marble', 'Marble'],
                          ] as Array<[FloorMaterialType, string]>
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setRoomDimensions({ floorMaterial: val })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                              (room.floorMaterial || 'solid') === val
                                ? 'bg-solid text-[#F4F1EA] border-ink'
                                : 'bg-surface text-muted border-ink/15 hover:border-ink/35'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Openings (Doors & Windows) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-olive m-0">
                      Doors & Windows ({openings.length})
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const w = 0.9;
                          addOpening({
                            type: 'door',
                            wall: 'south',
                            offsetFromCorner: Number(Math.max(0.2, room.width / 2 - w / 2).toFixed(2)),
                            width: w,
                          });
                        }}
                        className="px-2.5 py-1 rounded-full bg-solid text-[#F4F1EA] hover:bg-[#B5744C] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Door</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const w = 1.4;
                          addOpening({
                            type: 'window',
                            wall: 'north',
                            offsetFromCorner: Number(Math.max(0.2, room.width / 2 - w / 2).toFixed(2)),
                            width: w,
                          });
                        }}
                        className="px-2.5 py-1 rounded-full bg-surface border border-ink/20 text-ink hover:border-[#B5744C] hover:text-clay text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Window</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted m-0">
                    Tip: You can also use <strong>+ Door</strong> / <strong>+ Window</strong> in the canvas toolbar to click directly on any wall.
                  </p>

                  <div className="space-y-2.5">
                    {openings.map((op) => {
                      const wallLen = op.wall === 'north' || op.wall === 'south' ? room.width : room.length;
                      return (
                        <div
                          key={op.id}
                          className="bg-surface/80 p-3 rounded-xl border border-ink/10 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="capitalize font-semibold text-ink">
                                {op.type}
                              </span>
                              <div className="flex items-center gap-1">
                                {(['south', 'north', 'west', 'east'] as WallOrientation[]).map((w) => (
                                  <button
                                    key={w}
                                    type="button"
                                    onClick={() => {
                                      const nextWallLen = w === 'north' || w === 'south' ? room.width : room.length;
                                      const nextMax = Math.max(0.1, nextWallLen - op.width - 0.1);
                                      updateOpening(op.id, {
                                        wall: w,
                                        offsetFromCorner: Number(Math.min(op.offsetFromCorner, nextMax).toFixed(2)),
                                      });
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer transition-colors ${
                                      op.wall === w
                                        ? 'bg-solid text-[#F4F1EA]'
                                        : 'bg-ink/5 text-muted hover:bg-ink/15'
                                    }`}
                                    title={`${w} wall`}
                                  >
                                    {w.charAt(0)}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeOpening(op.id)}
                              className="p-1 text-status-red-500 hover:bg-status-red-50 rounded cursor-pointer transition-colors"
                              title="Remove opening"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="flex justify-between text-[11px] text-muted mb-0.5">
                                <span>Height</span>
                                <span className="font-mono text-olive">{(op.height ?? (op.type === 'window' ? 1.4 : 2.1)).toFixed(1)}m</span>
                              </div>
                              <input
                                type="range"
                                min={0.8}
                                max={room.height}
                                step={0.1}
                                value={op.height ?? (op.type === 'window' ? 1.4 : 2.1)}
                                onChange={(e) =>
                                  updateOpening(op.id, { height: Number(e.target.value) })
                                }
                                className="w-full accent-ink cursor-pointer"
                              />
                            </div>

                            <div>
                              <div className="flex justify-between text-[11px] text-muted mb-0.5">
                                <span>Width</span>
                                <span className="font-mono text-olive">{op.width.toFixed(1)}m</span>
                              </div>
                              <input
                                type="range"
                                min={0.6}
                                max={Math.min(2.8, Number((wallLen - 0.2).toFixed(1)))}
                                step={0.1}
                                value={op.width}
                                onChange={(e) => {
                                  const nextW = Number(e.target.value);
                                  const nextMax = Math.max(0.1, wallLen - nextW - 0.1);
                                  updateOpening(op.id, {
                                    width: nextW,
                                    offsetFromCorner: Number(Math.min(op.offsetFromCorner, nextMax).toFixed(2)),
                                  });
                                }}
                                className="w-full accent-[#B5744C] cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Add Opening Modal Dialog */}
      <AnimatePresence>
        {isOpeningModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-canvas text-ink w-full max-w-md p-6 rounded-2xl border border-ink/15 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-ink/10">
                <h3 className="font-display font-medium text-lg m-0">Add Architectural Opening</h3>
                <button
                  type="button"
                  onClick={() => setIsOpeningModalOpen(false)}
                  className="p-1 rounded hover:bg-ink/5 text-ink/70 hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddOpeningSubmit} className="space-y-4 text-xs font-sans">
                <div>
                  <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                    Opening Type
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['door', 'window', 'archway'] as OpeningType[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNewOpeningType(t)}
                        className={`py-2 px-3 rounded-lg capitalize border font-medium transition-all ${
                          newOpeningType === t
                            ? 'bg-solid text-[#F4F1EA] border-ink'
                            : 'bg-surface text-ink border-ink/15'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                    Wall Location
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['south', 'north', 'east', 'west'] as WallOrientation[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setNewOpeningWall(w)}
                        className={`py-2 px-2 rounded-lg capitalize border font-medium text-center transition-all ${
                          newOpeningWall === w
                            ? 'bg-solid text-[#F4F1EA] border-ink'
                            : 'bg-surface text-ink border-ink/15'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                      Offset from Corner (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.2}
                      max={8}
                      value={newOpeningOffset}
                      onChange={(e) => setNewOpeningOffset(Number(e.target.value))}
                      className="w-full bg-surface border border-ink/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                      Opening Width (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.6}
                      max={3.0}
                      value={newOpeningWidth}
                      onChange={(e) => setNewOpeningWidth(Number(e.target.value))}
                      className="w-full bg-surface border border-ink/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-ink/10">
                  <button
                    type="button"
                    onClick={() => setIsOpeningModalOpen(false)}
                    className="py-2 px-4 rounded-lg border border-ink/20 hover:bg-ink/5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-5 rounded-lg bg-solid text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Add Opening
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal for Creating a New Interior */}
      <AnimatePresence>
        {isNewInteriorOpen && (
          <div className="fixed inset-0 z-50 bg-[#161513]/40 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-canvas rounded-2xl border border-ink/15 max-w-md w-full p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-medium text-lg m-0">Create New Interior</h3>
                <button
                  type="button"
                  onClick={() => setIsNewInteriorOpen(false)}
                  className="p-1 rounded-full hover:bg-ink/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateNewInterior} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-semibold uppercase tracking-wider text-[11px] text-olive">
                      Interior Name
                    </label>
                    {interiorNameVoice.isSupported && (
                      <button
                        type="button"
                        onClick={interiorNameVoice.toggleListening}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                          interiorNameVoice.isListening
                            ? 'bg-[#B5744C] text-white border-[#B5744C]'
                            : 'bg-surface text-ink border-ink/15 hover:border-[#B5744C]'
                        }`}
                      >
                        {interiorNameVoice.isListening ? (
                          <>
                            <MicOff className="w-3 h-3" />
                            <span>Listening…</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3 h-3 text-clay" />
                            <span>Speak</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={newInteriorName}
                    onChange={(e) => setNewInteriorName(e.target.value)}
                    placeholder={suggestedName}
                    className="w-full bg-surface border border-ink/20 rounded-lg p-2.5 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1.5 uppercase tracking-wider text-[11px] text-olive">
                    Room Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {ROOM_CATEGORIES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          const preset = getRoomPreset(t);
                          setNewInteriorType(t);
                          setNewInteriorWidth(preset.width);
                          setNewInteriorLength(preset.length);
                          setNewInteriorHeight(preset.height);
                        }}
                        className={`py-2 px-3 rounded-lg border text-left font-medium transition-all cursor-pointer ${
                          newInteriorType === t
                            ? 'bg-solid text-[#F4F1EA] border-ink'
                            : 'bg-surface border-ink/15 text-ink'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <BudgetFields value={budgetDraft} onChange={setBudgetDraft} />
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                      Width (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.5}
                      max={15}
                      value={newInteriorWidth}
                      onChange={(e) => setNewInteriorWidth(Number(e.target.value))}
                      className="w-full bg-surface border border-ink/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                      Length (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.5}
                      max={15}
                      value={newInteriorLength}
                      onChange={(e) => setNewInteriorLength(Number(e.target.value))}
                      className="w-full bg-surface border border-ink/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-olive">
                      Height (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.0}
                      max={5.0}
                      value={newInteriorHeight}
                      onChange={(e) => setNewInteriorHeight(Number(e.target.value))}
                      className="w-full bg-surface border border-ink/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-ink/10">
                  <button
                    type="button"
                    onClick={() => setIsNewInteriorOpen(false)}
                    className="py-2 px-4 rounded-lg border border-ink/20 hover:bg-ink/5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-5 rounded-lg bg-solid text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Create &amp; Open
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
