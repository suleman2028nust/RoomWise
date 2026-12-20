'use client';

import BudgetFields from '@/components/studio/BudgetFields';
import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import RoomViewport from './RoomViewport';
import RoomSketch, { type SketchInput } from './RoomSketch';
import AIDesignerPanel from './AIDesignerPanel';
import { FURNITURE_CATALOG } from '@/data/furnitureCatalog';
import { ROOM_CATEGORIES, getRoomPreset } from '@/data/roomPresets';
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
  PencilRuler,
} from 'lucide-react';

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
    addFurnitureFromCatalog,
    backendOnline,
    backendProvider,
    isPreviewing,
    resetProject,
    settings,
  } = useRoomStore();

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
  const [newInteriorName, setNewInteriorName] = useState('New Living Room');
  const [newInteriorType, setNewInteriorType] = useState('Living room');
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

  const [sketching, setSketching] = useState(false);
  const sketchInput = React.useRef<SketchInput>(null);
  function runCommand(spoken: string) {
    if (sketchInput.current && !/^(stop listening|turn off (voice|mic)|disable voice|mic off|stop voice)$/i.test(spoken)) {
      sketchInput.current.submit(spoken);
      return;
    }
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
    if (sketching) setSketching(false);
    if (showVoiceHelp) setShowVoiceHelp(false);
    return null;
  }

  const categories = ['all', 'bed', 'seating', 'storage', 'table', 'kitchen', 'bath', 'lighting', 'decor'];
  const searchTerm = catalogSearch.trim().toLowerCase();
  const filteredCatalog = FURNITURE_CATALOG.filter((c) => {
    const matchesCategory = catalogCategory === 'all' || c.category === catalogCategory;
    if (!matchesCategory) return false;
    if (!searchTerm) return true;
    return (
      c.id === lookupItem(searchTerm, preferences.roomType, FURNITURE_CATALOG)?.id ||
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
    if (!newInteriorName.trim()) return;
    saveCurrentProject();
    createProject({
      name: newInteriorName.trim(),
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
      className="fixed inset-0 z-50 flex flex-col bg-[#F4F1EA] text-[#161513] select-none overflow-hidden"
    >
      {/* Studio Header Bar */}
      <header className="h-16 px-4 sm:px-6 border-b border-[#161513]/10 bg-[#F4F1EA]/90 backdrop-blur-md flex items-center justify-between shrink-0">
        <div inert={sketching} className="flex items-center gap-3">
          <span className="font-display font-medium text-2xl tracking-tight leading-none text-[#161513]">
            RoomWise
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C]" />

          {/* Project Title with inline rename & saved interiors switcher */}
          <div className="relative flex items-center gap-1">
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
                className="bg-white border border-[#161513]/20 rounded px-2 py-0.5 text-xs font-semibold text-[#161513] focus:outline-none focus:ring-1 focus:ring-[#B5744C]"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTitleInput(activeProjectName);
                  setIsEditingTitle(true);
                }}
                className="font-sans text-xs tracking-wider uppercase text-[#596034] font-semibold hover:underline cursor-pointer flex items-center gap-1.5"
                title="Click to rename project"
              >
                <span>{activeProjectName}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsProjectMenuOpen((prev) => !prev)}
              className="p-1 rounded-full hover:bg-black/5 text-[#4A453D] hover:text-[#161513] cursor-pointer transition-colors flex items-center gap-1 text-[11px] font-medium"
              title="Switch or create interiors"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span className="hidden xl:inline text-[11px] text-[#4A453D]">
                ({projects.length})
              </span>
            </button>

            {isProjectMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProjectMenuOpen(false)}
                />
                <div className="absolute left-0 top-full mt-2 w-72 bg-[#F4F1EA] border border-[#161513]/15 rounded-2xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#161513]/10 flex items-center justify-between bg-[#EFECE3]">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#596034] flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5" />
                      Saved Interiors ({projects.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNewInteriorName(`Interior ${projects.length + 1}`);
                        setIsNewInteriorOpen(true);
                        setIsProjectMenuOpen(false);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New</span>
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-[#161513]/5">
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
                            isActive ? 'bg-[#B5744C]/10' : 'hover:bg-black/5'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#161513] truncate flex items-center gap-1.5">
                              <span>{p.name}</span>
                            </div>
                            <div className="text-[11px] text-[#4A453D] font-mono">
                              {p.room.width}m × {p.room.length}m · {p.furniture.length} items
                            </div>
                          </div>
                          {isActive && <Check className="w-3.5 h-3.5 text-[#B5744C] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-2 border-t border-[#161513]/10 bg-[#EFECE3]/60">
                    <button
                      type="button"
                      onClick={handleSaveAsNew}
                      className="w-full py-2 px-3 rounded-xl bg-white border border-[#161513]/10 hover:border-[#B5744C] text-xs font-medium text-[#161513] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#596034]" />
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
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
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
        {!sketching && <div className="hidden md:flex items-center gap-2 text-xs text-[#4A453D] font-mono bg-[#161513]/5 px-3 py-1.5 rounded-full border border-[#161513]/10">
          <span>
            {formatLength(room.width, settings.units)} × {formatLength(room.length, settings.units)} ×{' '}
            {formatLength(room.height, settings.units)}
          </span>
          <span>·</span>
          <span>{formatArea(room.width * room.length, settings.units)}</span>
        </div>}

        {/* Right Actions: Voice Command, New Interior, Save, Reset & Exit */}
        <div className="flex items-center gap-2.5">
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
                  ? 'Voice commands require Chrome, Edge, or Safari'
                  : studioVoice.isListening
                  ? 'Stop voice command'
                  : 'Voice command (e.g. "Add lamp", "Switch to 2D", "Rotate")'
              }
              className={`text-xs font-medium px-3 py-1.5 rounded-full border flex items-center gap-1.5 transition-all shadow-2xs ${
                !studioVoice.isSupported
                  ? 'opacity-45 cursor-not-allowed bg-white border-[#161513]/10 text-[#4A453D]'
                  : studioVoice.isListening
                  ? 'bg-[#B5744C] text-white border-[#B5744C] cursor-pointer'
                  : 'bg-white border-[#161513]/15 text-[#161513] hover:border-[#B5744C] cursor-pointer'
              }`}
            >
              {studioVoice.isListening ? (
                <>
                  <MicOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Listening…</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-[#B5744C]" />
                  <span className="hidden sm:inline">Voice</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceHelp((v) => !v)}
              className="ml-1 w-6 h-6 rounded-full text-[#4A453D] hover:text-[#161513] hover:bg-black/5 flex items-center justify-center cursor-pointer"
              title="Supported voice commands"
              aria-label="Supported voice commands"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            {showVoiceHelp && (
              <div className="absolute right-0 top-11 z-50 w-72 bg-[#161513] text-[#F4F1EA] rounded-2xl p-4 shadow-2xl border border-white/10 text-xs space-y-2">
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
                  <li>In Sketch room, draw a rectangle and say <span className="text-[#DEC8A8]">“Bedroom, 12 by 14 feet”</span>. Mark a wall and say <span className="text-[#DEC8A8]">“Add a window here”</span>.</li>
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
                  <input name="command" aria-label="Studio command" placeholder="Type a command" className="min-w-0 flex-1 rounded-lg bg-white px-2 py-2 text-stone-900"/>
                  <button className="rounded-lg bg-[#DEC8A8] px-3 text-stone-900">Run</button>
                </form>
              </div>
            )}
          </div>

          {!sketching && <>
          <button
            type="button"
            onClick={() => {
              setNewInteriorName(`Interior ${projects.length + 1}`);
              setIsNewInteriorOpen(true);
            }}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
            title="Create a new interior without losing this one"
          >
            <Plus className="w-3.5 h-3.5 text-[#DEC8A8]" />
            <span className="hidden sm:inline">New Interior</span>
          </button>

          <button
            type="button"
            onClick={handleManualSave}
            className="text-xs font-medium px-3 py-1.5 rounded-full bg-white border border-[#161513]/10 text-[#161513] hover:bg-black/5 flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
            title="Save Project"
          >
            {savedBanner ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 font-semibold">Saved</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 text-[#596034]" />
                <span className="hidden sm:inline">Save</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={resetProject}
            className="text-xs text-[#4A453D] hover:text-[#161513] px-3 py-1.5 rounded-full hover:bg-black/5 transition-colors cursor-pointer hidden sm:block"
          >
            Reset
          </button>
          </>}

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close studio"
            className="w-9 h-9 rounded-full border border-[#161513]/15 flex items-center justify-center hover:bg-black/5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#B5744C]"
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
              <Mic className={`w-3.5 h-3.5 text-[#B5744C] ${studioVoice.isListening && !settings.reducedMotion ? 'animate-pulse' : ''}`} />
              <span>
                {studioVoice.isListening && studioVoice.interimTranscript
                  ? `“${studioVoice.interimTranscript}…”`
                  : voiceFeedback
                  ? voiceFeedback.text
                  : studioVoice.isListening
                  ? 'Listening for a command…'
                  : studioVoice.error}
              </span>
            </div>
          </div>
        )}

        {/* Left: Interactive 2D & 3D Room Viewport with Drag & Drop */}
        {sketching && <RoomSketch ref={sketchInput} close={()=>setSketching(false)}/>}
        <main inert={sketching} className="isolate relative min-h-[42vh] lg:min-h-0 flex-1 p-2 sm:p-5 overflow-hidden flex flex-col">
          <RoomViewport className="w-full h-full" />
          {!isPreviewing && <button type="button" onClick={()=>{setVoiceFeedback(null);setSketching(true);}}
            className="absolute bottom-5 right-5 sm:bottom-9 sm:right-9 z-10 flex gap-2 items-center rounded-full border border-stone-300 bg-white px-3 py-2 shadow-sm text-xs font-semibold cursor-pointer">
            <PencilRuler size={15}/>Sketch room
          </button>}
        </main>

        {/* Right: Sidebar Panel */}
        <aside inert={sketching} className="max-h-[49vh] lg:max-h-none w-full lg:w-[440px] xl:w-[480px] border-t lg:border-t-0 lg:border-l border-[#161513]/10 bg-[#EFECE3] flex flex-col shrink-0 overflow-hidden shadow-2xl">
          {/* Navigation Tabs */}
          <div className="flex border-b border-[#161513]/10 bg-[#F4F1EA] px-4 pt-2 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`flex-1 py-3 px-2 rounded-t-xl text-xs font-sans font-semibold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'ai'
                  ? 'bg-[#EFECE3] text-[#161513] border-t-2 border-[#B5744C]'
                  : 'text-[#4A453D] hover:text-[#161513]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#B5744C]" />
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
                  ? 'bg-[#EFECE3] text-[#161513] border-t-2 border-[#B5744C]'
                  : 'text-[#4A453D] hover:text-[#161513]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#596034]" />
              <span>Catalog</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('room')}
              className={`flex-1 py-3 px-2 rounded-t-xl text-xs font-sans font-semibold tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'room'
                  ? 'bg-[#EFECE3] text-[#161513] border-t-2 border-[#B5744C]'
                  : 'text-[#4A453D] hover:text-[#161513]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Room Specs</span>
            </button>
          </div>

          {/* Tab Content Container */}
          <div className="flex-1 p-5 overflow-y-auto">
            {/* Tab 1: AI Designer */}
            {activeTab === 'ai' && <AIDesignerPanel />}

            {/* Tab 2: Furniture Catalog */}
            {activeTab === 'catalog' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-medium text-lg m-0">Furniture Catalog</h3>
                  <span className="text-xs text-[#596034] font-medium font-mono">
                    {filteredCatalog.length} items
                  </span>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#4A453D]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search sofa, kitchen, vanity, mirror..."
                    className="w-full bg-white/80 border border-[#161513]/15 rounded-xl pl-8 pr-8 py-2 text-xs text-[#161513] placeholder:text-[#4A453D]/55 focus:outline-none focus:border-[#B5744C] transition-colors"
                  />
                  {catalogSearch && (
                    <button
                      type="button"
                      onClick={() => setCatalogSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4A453D]/60 hover:text-[#161513] cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Category Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatalogCategory(cat)}
                      className={`text-xs capitalize px-3 py-1.5 rounded-full border transition-all shrink-0 cursor-pointer ${
                        catalogCategory === cat
                          ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                          : 'bg-white/60 text-[#161513] border-[#161513]/15 hover:border-[#161513]/30'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Catalog Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredCatalog.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white/80 p-3 rounded-xl border border-[#161513]/10 hover:border-[#B5744C] transition-all flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] uppercase tracking-wider text-[#596034] font-semibold">
                            {item.category}
                          </span>
                          <span className="text-xs font-mono font-medium text-[#161513]">
                            ${item.price?.toLocaleString()}
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-[#161513] m-0 mb-1 leading-snug">
                          {item.name}
                        </h4>
                        <div className="text-[11px] font-mono text-[#4A453D]">
                          {item.dimensions.width}m × {item.dimensions.depth}m ×{' '}
                          {item.dimensions.height}m
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => addFurnitureFromCatalog(item.id)}
                        className="mt-3 w-full py-1.5 px-2.5 bg-[#161513] text-[#F4F1EA] rounded-lg text-xs font-medium flex items-center justify-center gap-1 hover:bg-[#B5744C] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Place in Room</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 3: Room Specs */}
            {activeTab === 'room' && (
              <div className="space-y-6">
                {/* Room Type & Theme (Immediate Preview + AI Sync) */}
                <div className="space-y-3 bg-white/70 p-4 rounded-xl border border-[#161513]/10">
                  <div>
                    <h3 className="font-display font-medium text-base m-0 mb-0.5">Room Type & Theme</h3>
                    <p className="text-[11px] text-[#4A453D] m-0">
                      Selecting a theme immediately updates wall & floor finishes (keeps your furniture).
                    </p>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#596034] mb-1.5">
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
                              ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                              : 'bg-white text-[#161513] border-[#161513]/15 hover:border-[#161513]/35'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#596034] mb-1.5">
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
                              ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                              : 'bg-white text-[#161513] border-[#161513]/15 hover:border-[#161513]/35'
                          }`}
                        >
                          <span className="flex items-center -space-x-1 shrink-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: theme.wallColor }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: theme.floorColor }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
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
                  <p className="text-xs text-[#4A453D] m-0">
                    Set room boundary dimensions in metres (South-West floor origin). Drag furniture on floorplan to reposition.
                  </p>
                </div>

                {/* Dimension Inputs */}
                <div className="space-y-3 bg-white/70 p-4 rounded-xl border border-[#161513]/10">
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
                      className="w-full accent-[#161513] cursor-pointer"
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
                      className="w-full accent-[#161513] cursor-pointer"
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
                      className="w-full accent-[#161513] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Room Colors */}
                <div className="space-y-3 pb-4 border-b border-[#161513]/10">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#596034] m-0">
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
                        className="text-[11px] text-[#B5744C] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Wall Color */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#4A453D] font-medium">Walls</span>
                      <div className="flex items-center gap-1">
                        {(['all', 'north', 'south', 'west', 'east'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setSelectedColorWall(w)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer transition-colors ${
                              selectedColorWall === w
                                ? 'bg-[#161513] text-[#F4F1EA]'
                                : 'bg-[#161513]/5 text-[#4A453D] hover:bg-[#161513]/15'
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
                                  ? 'border-[#161513] scale-110'
                                  : 'border-[#161513]/15'
                              }`}
                              style={{ backgroundColor: hex }}
                              title={`Wall color ${hex}`}
                            />
                          ))}
                          <label
                            className="w-6 h-6 rounded-full border border-[#161513]/25 bg-gradient-to-tr from-[#B5744C] via-[#DEC8A8] to-[#596034] cursor-pointer flex items-center justify-center overflow-hidden hover:scale-110 transition-transform"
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
                      <span className="text-[11px] text-[#4A453D] block mb-1">Wallpaper / Texture</span>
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
                                ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                                : 'bg-white text-[#4A453D] border-[#161513]/15 hover:border-[#161513]/35'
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
                      <span className="text-[#4A453D] font-medium">Floor</span>
                      <span className="font-mono text-[11px] text-[#596034]">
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
                              ? 'border-[#161513] scale-110'
                              : 'border-[#161513]/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={`Floor color ${hex}`}
                        />
                      ))}
                      <label
                        className="w-6 h-6 rounded-full border border-[#161513]/25 bg-gradient-to-tr from-[#8C6D4F] via-[#E8DFC8] to-[#564E46] cursor-pointer flex items-center justify-center overflow-hidden hover:scale-110 transition-transform"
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
                      <span className="text-[11px] text-[#4A453D] block mb-1">Flooring Material</span>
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
                                ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                                : 'bg-white text-[#4A453D] border-[#161513]/15 hover:border-[#161513]/35'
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
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#596034] m-0">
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
                        className="px-2.5 py-1 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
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
                        className="px-2.5 py-1 rounded-full bg-white border border-[#161513]/20 text-[#161513] hover:border-[#B5744C] hover:text-[#B5744C] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Window</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#4A453D] m-0">
                    Tip: You can also use <strong>+ Door</strong> / <strong>+ Window</strong> in the canvas toolbar to click directly on any wall.
                  </p>

                  <div className="space-y-2.5">
                    {openings.map((op) => {
                      const wallLen = op.wall === 'north' || op.wall === 'south' ? room.width : room.length;
                      return (
                        <div
                          key={op.id}
                          className="bg-white/80 p-3 rounded-xl border border-[#161513]/10 space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="capitalize font-semibold text-[#161513]">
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
                                        ? 'bg-[#161513] text-[#F4F1EA]'
                                        : 'bg-[#161513]/5 text-[#4A453D] hover:bg-[#161513]/15'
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
                              className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer transition-colors"
                              title="Remove opening"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="flex justify-between text-[11px] text-[#4A453D] mb-0.5">
                                <span>Height</span>
                                <span className="font-mono text-[#596034]">{(op.height ?? (op.type === 'window' ? 1.4 : 2.1)).toFixed(1)}m</span>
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
                                className="w-full accent-[#161513] cursor-pointer"
                              />
                            </div>

                            <div>
                              <div className="flex justify-between text-[11px] text-[#4A453D] mb-0.5">
                                <span>Width</span>
                                <span className="font-mono text-[#596034]">{op.width.toFixed(1)}m</span>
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
              className="bg-[#F4F1EA] text-[#161513] w-full max-w-md p-6 rounded-2xl border border-[#161513]/15 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#161513]/10">
                <h3 className="font-display font-medium text-lg m-0">Add Architectural Opening</h3>
                <button
                  type="button"
                  onClick={() => setIsOpeningModalOpen(false)}
                  className="p-1 rounded hover:bg-black/5 text-[#161513]/70 hover:text-[#161513]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddOpeningSubmit} className="space-y-4 text-xs font-sans">
                <div>
                  <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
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
                            ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                            : 'bg-white text-[#161513] border-[#161513]/15'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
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
                            ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                            : 'bg-white text-[#161513] border-[#161513]/15'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Offset from Corner (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.2}
                      max={8}
                      value={newOpeningOffset}
                      onChange={(e) => setNewOpeningOffset(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Opening Width (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.6}
                      max={3.0}
                      value={newOpeningWidth}
                      onChange={(e) => setNewOpeningWidth(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#161513]/10">
                  <button
                    type="button"
                    onClick={() => setIsOpeningModalOpen(false)}
                    className="py-2 px-4 rounded-lg border border-[#161513]/20 hover:bg-black/5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-5 rounded-lg bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors"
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
              className="bg-[#F4F1EA] rounded-2xl border border-[#161513]/15 max-w-md w-full p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-medium text-lg m-0">Create New Interior</h3>
                <button
                  type="button"
                  onClick={() => setIsNewInteriorOpen(false)}
                  className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateNewInterior} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-semibold uppercase tracking-wider text-[11px] text-[#596034]">
                      Interior Name
                    </label>
                    {interiorNameVoice.isSupported && (
                      <button
                        type="button"
                        onClick={interiorNameVoice.toggleListening}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                          interiorNameVoice.isListening
                            ? 'bg-[#B5744C] text-white border-[#B5744C]'
                            : 'bg-white text-[#161513] border-[#161513]/15 hover:border-[#B5744C]'
                        }`}
                      >
                        {interiorNameVoice.isListening ? (
                          <>
                            <MicOff className="w-3 h-3" />
                            <span>Listening…</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3 h-3 text-[#B5744C]" />
                            <span>Speak</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={newInteriorName}
                    onChange={(e) => setNewInteriorName(e.target.value)}
                    placeholder="e.g., Guest Bedroom, Cozy Lounge"
                    className="w-full bg-white border border-[#161513]/20 rounded-lg p-2.5 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1.5 uppercase tracking-wider text-[11px] text-[#596034]">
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
                            ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                            : 'bg-white border-[#161513]/15 text-[#161513]'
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
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Width (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.5}
                      max={15}
                      value={newInteriorWidth}
                      onChange={(e) => setNewInteriorWidth(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Length (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.5}
                      max={15}
                      value={newInteriorLength}
                      onChange={(e) => setNewInteriorLength(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Height (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.0}
                      max={5.0}
                      value={newInteriorHeight}
                      onChange={(e) => setNewInteriorHeight(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-lg p-2 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#161513]/10">
                  <button
                    type="button"
                    onClick={() => setIsNewInteriorOpen(false)}
                    className="py-2 px-4 rounded-lg border border-[#161513]/20 hover:bg-black/5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-5 rounded-lg bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors"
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
