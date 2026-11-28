'use client';

import React, { use, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomViewport from '@/components/studio/RoomViewport';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  ArrowLeft,
  Compass,
  Calendar,
  Layers,
  Sparkles,
  Download,
  Copy,
  Trash2,
  CheckCircle2,
  Tag,
  Maximize2,
  DollarSign,
  DoorOpen,
} from 'lucide-react';

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>;
}

function ProjectDetailContent({ params }: ProjectDetailPageProps) {
  const router = useRouter();
  const { id } = use(params);

  const {
    projects,
    loadProject,
    openStudio,
    duplicateProject,
    deleteProject,
    initFromStorage,
  } = useRoomStore();

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    initFromStorage();
  }, [initFromStorage]);

  const project = projects.find((p) => p.id === id);

  if (!project) {
    return (
      <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col">
        <AppHeader />
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <h2 className="font-display font-medium text-2xl text-[#161513] mb-2">
            Project Not Found
          </h2>
          <p className="text-xs text-[#4A453D] mb-6">
            The requested room project does not exist or has been deleted.
          </p>
          <Link
            href="/projects"
            className="px-5 py-2.5 rounded-full bg-[#161513] text-[#F4F1EA] text-xs font-semibold hover:bg-[#B5744C] transition-all text-decoration-none"
          >
            Return to Projects
          </Link>
        </main>
        <AppFooter />
      </div>
    );
  }

  const areaSqM = (project.room.width * project.room.length).toFixed(1);
  const areaSqFt = Math.round(project.room.width * project.room.length * 10.764);
  const totalCost = project.furniture.reduce((sum, f) => sum + (f.price || 0), 0);

  const handleLaunchStudio = () => {
    loadProject(project.id);
    openStudio();
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(project, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${project.name.toLowerCase().replace(/\s+/g, '-')}.roomwise.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleDelete = () => {
    if (confirm(`Are you sure you want to delete "${project.name}"?`)) {
      deleteProject(project.id);
      router.push('/projects');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Back Link */}
        <div className="mb-6">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-sans text-[#4A453D] hover:text-[#161513] transition-colors text-decoration-none group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span>Back to All Projects</span>
          </Link>
        </div>

        {/* Project Header Bar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#161513]/10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] font-medium font-sans uppercase tracking-wider bg-[#161513]/5 text-[#596034] px-2.5 py-1 rounded-full border border-[#161513]/10">
                {project.preferences.roomType}
              </span>
              <span className="text-[11px] font-medium font-sans uppercase tracking-wider bg-[#B5744C]/10 text-[#B5744C] px-2.5 py-1 rounded-full border border-[#B5744C]/20">
                {project.preferences.style}
              </span>
            </div>

            <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl text-[#161513] m-0 tracking-tight">
              {project.name}
            </h1>

            <p className="font-sans text-sm text-[#4A453D] mt-2 max-w-2xl font-light leading-relaxed">
              {project.description || project.preferences.brief}
            </p>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="py-2.5 px-4 rounded-full border border-[#161513]/15 bg-white/70 hover:bg-white text-xs font-sans font-medium text-[#161513] flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-[#596034]" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const newId = duplicateProject(project.id);
                router.push(`/projects/${newId}`);
              }}
              className="py-2.5 px-4 rounded-full border border-[#161513]/15 bg-white/70 hover:bg-white text-xs font-sans font-medium text-[#161513] flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            >
              <Copy className="w-3.5 h-3.5 text-[#4A453D]" />
              <span>Duplicate</span>
            </button>

            {projects.length > 1 && (
              <button
                type="button"
                onClick={handleDelete}
                className="py-2.5 px-3 rounded-full border border-red-200 bg-red-50/50 hover:bg-red-100/70 text-xs font-sans font-medium text-red-700 flex items-center gap-1 transition-all cursor-pointer"
                title="Delete project"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleLaunchStudio}
              className="py-2.5 px-6 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-sans font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <Compass className="w-4 h-4 text-[#DEC8A8]" />
              <span>Open in Studio</span>
            </button>
          </div>
        </section>

        {/* Room Spec Metrics Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-8">
          <div className="bg-white/70 p-4 rounded-2xl border border-[#161513]/10">
            <div className="text-[11px] font-sans uppercase tracking-wider text-[#596034] font-semibold mb-1">
              Dimensions
            </div>
            <div className="font-display font-medium text-xl text-[#161513]">
              {project.room.width}m × {project.room.length}m
            </div>
            <div className="text-xs text-[#4A453D] font-mono mt-0.5">
              {project.room.height}m ceiling
            </div>
          </div>

          <div className="bg-white/70 p-4 rounded-2xl border border-[#161513]/10">
            <div className="text-[11px] font-sans uppercase tracking-wider text-[#596034] font-semibold mb-1">
              Total Area
            </div>
            <div className="font-display font-medium text-xl text-[#161513]">
              {areaSqM} m²
            </div>
            <div className="text-xs text-[#4A453D] font-mono mt-0.5">
              {areaSqFt} sq ft
            </div>
          </div>

          <div className="bg-white/70 p-4 rounded-2xl border border-[#161513]/10">
            <div className="text-[11px] font-sans uppercase tracking-wider text-[#596034] font-semibold mb-1">
              Furniture
            </div>
            <div className="font-display font-medium text-xl text-[#161513]">
              {project.furniture.length} Pieces
            </div>
            <div className="text-xs text-[#4A453D] font-mono mt-0.5">
              {project.openings.length} openings
            </div>
          </div>

          <div className="bg-white/70 p-4 rounded-2xl border border-[#161513]/10">
            <div className="text-[11px] font-sans uppercase tracking-wider text-[#596034] font-semibold mb-1">
              Est. Total Cost
            </div>
            <div className="font-display font-medium text-xl text-[#161513]">
              ${totalCost.toLocaleString()}
            </div>
            <div className="text-xs text-[#4A453D] font-mono mt-0.5">
              {project.preferences.currency || 'USD'}
            </div>
          </div>
        </section>

        {/* Two-column Layout: Visual Viewport Preview + Itemized Inventory */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Room Viewport Embed */}
          <div className="lg:col-span-7 bg-white/60 p-4 rounded-3xl border border-[#161513]/10 shadow-sm flex flex-col">
            <div className="flex items-center justify-between pb-3 px-2 border-b border-[#161513]/10 mb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#B5744C]" />
                <span className="font-display font-medium text-sm text-[#161513]">
                  Interactive Room Canvas
                </span>
              </div>
              <button
                type="button"
                onClick={handleLaunchStudio}
                className="text-xs font-semibold text-[#596034] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Full Screen</span>
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>

            <div className="h-[480px] w-full rounded-2xl overflow-hidden">
              <RoomViewport className="w-full h-full" />
            </div>

            {/* Harmonized Palette preview */}
            {project.activePalette && project.activePalette.length > 0 && (
              <div className="mt-4 pt-3 border-t border-[#161513]/10 px-2 flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#596034] uppercase tracking-wider">
                  Color Palette:
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {project.activePalette.map((swatch, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 bg-white/90 px-2.5 py-1 rounded-full text-xs border border-[#161513]/10"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span className="text-[11px] font-sans">{swatch.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Itemized Furniture List */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white/80 p-5 rounded-3xl border border-[#161513]/10 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-[#161513]/10 mb-4">
                <h3 className="font-display font-medium text-base text-[#161513] m-0">
                  Itemized Furniture ({project.furniture.length})
                </h3>
                <span className="text-xs font-mono text-[#596034]">
                  ${totalCost.toLocaleString()}
                </span>
              </div>

              {project.furniture.length === 0 ? (
                <p className="text-xs text-[#4A453D] py-4 text-center">
                  No furniture items in this room yet. Open Studio to place items.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {project.furniture.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 bg-white rounded-xl border border-[#161513]/10 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: item.color || '#CBBBA7' }}
                        />
                        <div>
                          <h4 className="font-medium text-[#161513] m-0 leading-tight">
                            {item.name}
                          </h4>
                          <span className="text-[11px] font-mono text-[#4A453D]">
                            {item.dimensions.width}m × {item.dimensions.depth}m · x:{item.position.x.toFixed(1)}, z:{item.position.z.toFixed(1)}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="font-mono font-medium text-[#161513]">
                          ${item.price?.toLocaleString()}
                        </span>
                        <div className="text-[10px] uppercase tracking-wider text-[#596034]">
                          {item.category}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Architectural Openings summary */}
            <div className="bg-white/80 p-5 rounded-3xl border border-[#161513]/10 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-[#161513]/10 mb-3">
                <div className="flex items-center gap-2">
                  <DoorOpen className="w-4 h-4 text-[#596034]" />
                  <h3 className="font-display font-medium text-base text-[#161513] m-0">
                    Openings & Doors ({project.openings.length})
                  </h3>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {project.openings.map((op) => (
                  <div
                    key={op.id}
                    className="p-2.5 bg-white rounded-xl border border-[#161513]/10 flex items-center justify-between"
                  >
                    <span className="capitalize font-medium text-[#161513]">
                      {op.type} on {op.wall} wall
                    </span>
                    <span className="font-mono text-[#596034] text-[11px]">
                      {op.width}m width ({op.offsetFromCorner}m offset)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}

export default function ProjectDetailPage(props: ProjectDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F1EA] flex items-center justify-center">
          <div className="text-xs font-mono text-[#596034] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#B5744C] animate-pulse" />
            <span>Loading Project Workspace…</span>
          </div>
        </div>
      }
    >
      <ProjectDetailContent {...props} />
    </Suspense>
  );
}
