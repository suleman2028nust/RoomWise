'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import { ROOM_CATEGORIES, getRoomPreset } from '@/data/roomPresets';
import { formatLength, formatArea } from '@/lib/units';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import type { ProjectsVoiceAction } from '@/components/navigation/GlobalVoiceControl';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  FolderKanban,
  Plus,
  Search,
  LayoutGrid,
  List,
  Heart,
  MoreVertical,
  Calendar,
  Layers,
  Compass,
  ArrowRight,
  Maximize2,
  Trash2,
  Copy,
  Edit2,
  Sparkles,
  ExternalLink,
  X,
  Check,
  Download,
  Mic,
  MicOff,
} from 'lucide-react';

const ROOM_TYPES = ['All', ...ROOM_CATEGORIES];

export default function ProjectsPage() {
  const router = useRouter();
  const {
    projects,
    activeProjectId,
    loadProject,
    openStudio,
    createProject,
    duplicateProject,
    deleteProject,
    renameProject,
    toggleFavoriteProject,
    initFromStorage,
    settings,
    exportSelectedProjectsJSON,
  } = useRoomStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Create Project Modal state
  const defaultLivingPreset = getRoomPreset('Living room');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newName, setNewName] = useState('Primary Living Suite');
  const [newRoomType, setNewRoomType] = useState(defaultLivingPreset.type);
  const [newWidth, setNewWidth] = useState(defaultLivingPreset.width);
  const [newLength, setNewLength] = useState(defaultLivingPreset.length);
  const [newHeight, setNewHeight] = useState(defaultLivingPreset.height);

  // Delete confirmation modal state
  const [projectToDelete, setProjectToDelete] = useState<{ id: string; name: string } | null>(null);

  // Rename modal state
  const [projectToRename, setProjectToRename] = useState<{ id: string; name: string } | null>(null);
  const [renameInputValue, setRenameInputValue] = useState('');

  const searchVoice = useSpeechRecognition({
    onFinalResult: (spoken) => setSearchQuery(spoken),
  });

  const modalNameVoice = useSpeechRecognition({
    onFinalResult: (spoken) => setNewName(spoken),
  });

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    initFromStorage();
  }, [initFromStorage, router]);

  useEffect(() => {
    const applyVoiceAction = (action: ProjectsVoiceAction) => {
      if (action.type === 'FILTER') setSelectedType(action.roomType);
      else if (action.type === 'SEARCH') setSearchQuery(action.query);
      else if (action.type === 'VIEW') setViewMode(action.viewMode);
      else if (action.type === 'DELETE_PROJECT') {
        // Open the delete confirmation modal for the already-matched project
        setProjectToDelete({ id: action.id, name: action.name });
      } else if (action.type === 'RENAME_PROJECT') {
        // Open rename modal pre-filled with new name so user just confirms
        setProjectToRename({ id: action.id, name: action.name });
        setRenameInputValue(action.newName);
      } else if (action.type === 'OPEN_CREATE') {
        setIsCreateModalOpen(true);
      }
    };

    const win = window as unknown as { __roomwisePendingProjectsVoice?: ProjectsVoiceAction };
    if (win.__roomwisePendingProjectsVoice) {
      applyVoiceAction(win.__roomwisePendingProjectsVoice);
      delete win.__roomwisePendingProjectsVoice;
    }

    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ProjectsVoiceAction>).detail;
      if (detail) applyVoiceAction(detail);
    };
    window.addEventListener('roomwise:projects-voice', handler);
    return () => window.removeEventListener('roomwise:projects-voice', handler);
  }, []);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSearch =
        project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        project.preferences.roomType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        project.preferences.style.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType =
        selectedType === 'All' ||
        project.preferences.roomType.toLowerCase() === selectedType.toLowerCase();

      return matchesSearch && matchesType;
    });
  }, [projects, searchQuery, selectedType]);

  const handleOpenStudio = (id: string) => {
    loadProject(id);
    openStudio();
  };

  const handleExportProject = (id: string, name: string) => {
    const jsonStr = exportSelectedProjectsJSON([id]);
    const filename = `roomwise-${name.toLowerCase().replace(/\s+/g, '-').slice(0, 30)}-${new Date().toISOString().slice(0, 10)}.json`;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(jsonStr);
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', filename);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newId = createProject({
      name: newName.trim(),
      roomType: newRoomType,
      width: Number(newWidth),
      length: Number(newLength),
      height: Number(newHeight),
    });

    setIsCreateModalOpen(false);
    openStudio();
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (projectToRename && renameInputValue.trim()) {
      renameProject(projectToRename.id, renameInputValue.trim());
      setProjectToRename(null);
    }
  };

  const totalArea = projects.reduce(
    (sum, p) => sum + p.room.width * p.room.length,
    0
  );
  const totalFurnitureCount = projects.reduce(
    (sum, p) => sum + p.furniture.length,
    0
  );

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Top Header & Page Summary */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#161513]/10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-full bg-[#B5744C]" />
              <span className="font-sans text-xs uppercase tracking-widest text-[#596034] font-semibold">
                Project Workspace
              </span>
            </div>
            <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#161513] m-0">
              Your Room Projects
            </h1>
            <p className="font-sans text-sm sm:text-base text-[#4A453D] mt-2 max-w-xl font-light">
              Manage architectural room layouts, review itemized furniture inventories, and launch the 2D/3D studio.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick stats pill */}
            <div className="hidden lg:flex items-center gap-3 bg-white/70 px-4 py-2.5 rounded-full border border-[#161513]/10 text-xs font-mono">
              <span>{projects.length} Rooms</span>
              <span className="text-[#161513]/30">|</span>
              <span>{formatArea(totalArea, settings.units)} Total Area</span>
              <span className="text-[#161513]/30">|</span>
              <span>{totalFurnitureCount} Items</span>
            </div>

            {/* Create Project Button */}
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="px-5 py-3 rounded-full bg-[#161513] text-[#F4F1EA] text-xs sm:text-sm font-medium font-sans flex items-center gap-2 hover:bg-[#B5744C] hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer shadow-md"
            >
              <Plus className="w-4 h-4 text-[#DEC8A8]" />
              <span>Create New Room</span>
            </button>
          </div>
        </section>

        {/* Filter and Search Bar */}
        <section className="py-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Room Type Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {ROOM_TYPES.map((type) => {
              const active = selectedType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSelectedType(type)}
                  className={`text-xs font-medium px-4 py-2 rounded-full border transition-all shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                      : 'bg-white/70 text-[#161513] border-[#161513]/15 hover:border-[#161513]/30'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>

          {/* Search Input & Grid/List view toggle */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#161513]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search rooms or styles…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/90 border border-[#161513]/15 rounded-full pl-9 pr-14 py-2 text-xs font-sans placeholder:text-[#161513]/40 focus:outline-none focus:ring-1 focus:ring-[#B5744C]"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1 text-[#161513]/40 hover:text-[#161513] cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {searchVoice.isSupported && (
                  <button
                    type="button"
                    onClick={searchVoice.toggleListening}
                    className={`p-1 rounded-full transition-colors cursor-pointer ${
                      searchVoice.isListening
                        ? 'bg-[#B5744C] text-white'
                        : 'text-[#B5744C] hover:bg-[#B5744C]/10'
                    }`}
                    title={searchVoice.isListening ? 'Stop voice search' : 'Search by voice'}
                  >
                    {searchVoice.isListening ? (
                      <MicOff className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="hidden sm:flex items-center p-1 bg-white/70 rounded-full border border-[#161513]/15">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[#161513] text-[#F4F1EA]' : 'text-[#161513]/60 hover:text-[#161513]'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  viewMode === 'list' ? 'bg-[#161513] text-[#F4F1EA]' : 'text-[#161513]/60 hover:text-[#161513]'
                }`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Projects View */}
        {filteredProjects.length === 0 ? (
          <div className="py-20 text-center bg-white/50 rounded-3xl border border-dashed border-[#161513]/20 p-8 my-6">
            <div className="w-12 h-12 rounded-2xl bg-[#161513]/5 text-[#596034] mx-auto flex items-center justify-center mb-4">
              <FolderKanban className="w-6 h-6" />
            </div>
            <h3 className="font-display font-medium text-xl text-[#161513] mb-1">
              No matching room projects
            </h3>
            <p className="font-sans text-xs text-[#4A453D] max-w-sm mx-auto mb-6">
              {searchQuery
                ? `No room designs matched "${searchQuery}". Try clearing search or changing the filter.`
                : 'You have not created any room projects in this category yet.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedType('All');
                setIsCreateModalOpen(true);
              }}
              className="px-5 py-2.5 rounded-full bg-[#161513] text-[#F4F1EA] text-xs font-semibold hover:bg-[#B5744C] transition-all cursor-pointer"
            >
              Create New Room Design
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          /* Grid View Layout */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
            {filteredProjects.map((project, idx) => {
              const areaSqM = (project.room.width * project.room.length).toFixed(1);
              const areaSqFt = Math.round(project.room.width * project.room.length * 10.764);
              const dateStr = new Date(project.updatedAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                timeZone: 'UTC',
              });

              return (
                <motion.article
                  key={project.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className="bg-white/80 rounded-2xl border border-[#161513]/10 overflow-hidden hover:border-[#B5744C]/50 hover:shadow-xl transition-all duration-300 flex flex-col group"
                >
                  {/* Thumbnail Banner with Room Image */}
                  <div className="relative aspect-[16/10] overflow-hidden bg-[#161513]/5">
                    <img
                      src={project.thumbnail || 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=800'}
                      alt={project.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

                    {/* Room Type badge */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-[#161513]/80 backdrop-blur-md text-[#F4F1EA] px-3 py-1 rounded-full text-[11px] font-sans font-medium">
                      <span>{project.preferences.roomType}</span>
                    </div>

                    {/* Favorite Toggle button */}
                    <button
                      type="button"
                      onClick={() => toggleFavoriteProject(project.id)}
                      className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/40 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/60 transition-colors cursor-pointer"
                      title={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          project.isFavorite ? 'fill-[#B5744C] text-[#B5744C]' : 'text-white'
                        }`}
                      />
                    </button>

                    {/* Dimensions Pill on bottom left of thumbnail */}
                    <div className="absolute bottom-3 left-3 text-[11px] font-mono text-white/90 bg-black/50 backdrop-blur-xs px-2.5 py-1 rounded-md">
                      {formatLength(project.room.width, settings.units)} ×{' '}
                      {formatLength(project.room.length, settings.units)} ·{' '}
                      {formatArea(project.room.width * project.room.length, settings.units)}
                    </div>
                  </div>

                  {/* Card Content Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <Link
                          href={`/projects/${project.id}`}
                          className="font-display font-medium text-lg text-[#161513] hover:text-[#B5744C] transition-colors leading-snug text-decoration-none"
                        >
                          {project.name}
                        </Link>
                      </div>

                      <p className="font-sans text-xs text-[#4A453D] line-clamp-2 leading-relaxed mb-4 font-light">
                        {project.description || `${project.preferences.style} aesthetic with ${project.furniture.length} items.`}
                      </p>

                      {/* Palette Preview */}
                      {project.activePalette && project.activePalette.length > 0 && (
                        <div className="flex items-center gap-1 mb-4">
                          {project.activePalette.map((swatch, sIdx) => (
                            <span
                              key={sIdx}
                              className="w-3.5 h-3.5 rounded-full border border-black/10 shadow-2xs"
                              style={{ backgroundColor: swatch.hex }}
                              title={swatch.name}
                            />
                          ))}
                          <span className="text-[11px] text-[#4A453D]/70 font-sans ml-1.5">
                            {project.preferences.style}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="pt-4 border-t border-[#161513]/10 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1 text-[#4A453D] text-[11px] font-mono">
                        <Calendar className="w-3.5 h-3.5 text-[#596034]" />
                        <span>{dateStr}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* More actions menu buttons */}
                        <button
                          type="button"
                          onClick={() => handleExportProject(project.id, project.name)}
                          className="p-1.5 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5 cursor-pointer transition-colors"
                          title="Download project JSON"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => duplicateProject(project.id)}
                          className="p-1.5 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5 cursor-pointer transition-colors"
                          title="Duplicate project"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setProjectToRename({ id: project.id, name: project.name });
                            setRenameInputValue(project.name);
                          }}
                          className="p-1.5 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5 cursor-pointer transition-colors"
                          title="Rename project"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setProjectToDelete({ id: project.id, name: project.name })}
                            className="p-1.5 rounded-lg text-red-500/70 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                            title="Delete project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Primary Open Studio Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenStudio(project.id)}
                          className="ml-1 py-1.5 px-3 rounded-lg bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] font-sans font-medium text-xs flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5 text-[#DEC8A8]" />
                          <span>Studio</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          /* List View Layout */
          <div className="bg-white/80 rounded-2xl border border-[#161513]/10 divide-y divide-[#161513]/10 overflow-hidden shadow-xs">
            {filteredProjects.map((project) => (
              <div
                key={project.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-black/[0.02] transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-[#161513]/10">
                    <img
                      src={project.thumbnail || 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=300'}
                      alt={project.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/projects/${project.id}`}
                        className="font-display font-medium text-base text-[#161513] hover:text-[#B5744C] text-decoration-none"
                      >
                        {project.name}
                      </Link>
                      <span className="text-[11px] font-medium bg-[#161513]/5 text-[#596034] px-2 py-0.5 rounded-full">
                        {project.preferences.roomType}
                      </span>
                    </div>

                    <div className="text-xs text-[#4A453D] font-mono mt-1 flex items-center gap-2">
                      <span>
                        {formatLength(project.room.width, settings.units)} ×{' '}
                        {formatLength(project.room.length, settings.units)}
                      </span>
                      <span>·</span>
                      <span>{project.furniture.length} items</span>
                      <span>·</span>
                      <span>{project.preferences.style}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleExportProject(project.id, project.name)}
                    className="p-2 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5 cursor-pointer transition-colors"
                    title="Download project JSON"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => duplicateProject(project.id)}
                    className="p-2 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5"
                    title="Duplicate"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenStudio(project.id)}
                    className="py-2 px-4 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#DEC8A8]" />
                    <span>Open in Studio</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Project Modal Dialog */}
      <AnimatePresence>
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="bg-[#F4F1EA] text-[#161513] w-full max-w-lg p-6 sm:p-8 rounded-3xl border border-[#161513]/15 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#161513]/10">
                <div>
                  <h3 className="font-display font-medium text-2xl m-0 tracking-tight text-[#161513]">
                    Create New Room Design
                  </h3>
                  <p className="text-xs text-[#4A453D] mt-1 m-0">
                    Define boundary dimensions and room purpose. You can refine everything in Studio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-1 rounded-full hover:bg-black/5 text-[#161513]/60"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs font-sans">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold uppercase tracking-wider text-[11px] text-[#596034]">
                      Project Name
                    </label>
                    {modalNameVoice.isSupported && (
                      <button
                        type="button"
                        onClick={modalNameVoice.toggleListening}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                          modalNameVoice.isListening
                            ? 'bg-[#B5744C] text-white border-[#B5744C]'
                            : 'bg-white text-[#161513] border-[#161513]/15 hover:border-[#B5744C]'
                        }`}
                      >
                        {modalNameVoice.isListening ? (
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
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Master Bedroom Sanctuary, Attic Loft"
                    className="w-full bg-white border border-[#161513]/20 rounded-xl p-3 text-sm focus:ring-1 focus:ring-[#B5744C] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                    Room Category
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {ROOM_CATEGORIES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          const preset = getRoomPreset(type);
                          setNewRoomType(type);
                          setNewWidth(preset.width);
                          setNewLength(preset.length);
                          setNewHeight(preset.height);
                        }}
                        className={`p-2.5 rounded-xl text-left border text-xs font-medium transition-all cursor-pointer ${
                          newRoomType === type
                            ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                            : 'bg-white text-[#161513] border-[#161513]/15 hover:border-[#161513]/30'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Width (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.5}
                      max={15}
                      value={newWidth}
                      onChange={(e) => setNewWidth(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-xl p-2.5 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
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
                      value={newLength}
                      onChange={(e) => setNewLength(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-xl p-2.5 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 uppercase tracking-wider text-[11px] text-[#596034]">
                      Height (m)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={2.2}
                      max={5}
                      value={newHeight}
                      onChange={(e) => setNewHeight(Number(e.target.value))}
                      className="w-full bg-white border border-[#161513]/20 rounded-xl p-2.5 font-mono text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                    />
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-2 border-t border-[#161513]/10">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="py-2.5 px-4 rounded-xl border border-[#161513]/20 hover:bg-black/5 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 px-6 rounded-xl bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-semibold cursor-pointer transition-colors shadow-md flex items-center gap-1.5"
                  >
                    <span>Create & Launch Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {projectToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#F4F1EA] text-[#161513] w-full max-w-sm p-6 rounded-3xl border border-red-200 shadow-2xl space-y-4"
            >
              <h3 className="font-display font-medium text-lg text-red-950 m-0">
                Delete Project?
              </h3>
              <p className="text-xs text-[#4A453D] leading-relaxed m-0">
                Are you sure you want to delete <strong className="text-[#161513]">"{projectToDelete.name}"</strong>? This will remove its furniture layout and room dimensions from local storage.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProjectToDelete(null)}
                  className="py-2 px-4 rounded-xl border border-[#161513]/20 text-xs font-medium hover:bg-black/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteProject(projectToDelete.id);
                    setProjectToDelete(null);
                  }}
                  className="py-2 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rename Modal */}
      <AnimatePresence>
        {projectToRename && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#F4F1EA] text-[#161513] w-full max-w-sm p-6 rounded-3xl border border-[#161513]/15 shadow-2xl space-y-4"
            >
              <h3 className="font-display font-medium text-lg m-0">Rename Project</h3>
              <form onSubmit={handleRenameSubmit} className="space-y-3">
                <input
                  type="text"
                  autoFocus
                  required
                  value={renameInputValue}
                  onChange={(e) => setRenameInputValue(e.target.value)}
                  className="w-full bg-white border border-[#161513]/20 rounded-xl p-2.5 text-xs focus:ring-1 focus:ring-[#B5744C] outline-none"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setProjectToRename(null)}
                    className="py-2 px-3 rounded-xl border border-[#161513]/20 text-xs font-medium hover:bg-black/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 rounded-xl bg-[#161513] hover:bg-[#B5744C] text-[#F4F1EA] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Save
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Studio Modal Overlay */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}
