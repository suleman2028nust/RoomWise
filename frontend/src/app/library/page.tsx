'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import { DESIGN_CONCEPTS } from '@/data/designConcepts';
import { DesignConcept } from '@/types/roomwise';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  Sparkles,
  Compass,
  Plus,
  Check,
  ArrowRight,
  Palette,
  Layers,
  CheckCircle2,
} from 'lucide-react';

export default function DesignLibraryPage() {
  const router = useRouter();
  const { applyDesignConcept, createProject, openStudio } = useRoomStore();

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
    }
  }, [router]);

  const [selectedStyle, setSelectedStyle] = useState<string>('All');
  const [appliedConceptId, setAppliedConceptId] = useState<string | null>(null);

  const styleFilters = ['All', ...DESIGN_CONCEPTS.map((c) => c.style)];

  const filteredConcepts =
    selectedStyle === 'All'
      ? DESIGN_CONCEPTS
      : DESIGN_CONCEPTS.filter((c) => c.style === selectedStyle);

  const handleApplyToActive = (concept: DesignConcept) => {
    applyDesignConcept(concept);
    setAppliedConceptId(concept.id);
    setTimeout(() => setAppliedConceptId(null), 2500);
  };

  const handleCreateWithConcept = (concept: DesignConcept) => {
    const newId = createProject({
      name: `${concept.name} Room`,
      roomType: 'Bedroom',
      width: 5.5,
      length: 6.0,
      height: 2.8,
      style: concept.style,
    });
    applyDesignConcept(concept);
    openStudio();
  };

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header Block */}
        <section className="pb-8 border-b border-[#161513]/10">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#B5744C]" />
            <span className="font-sans text-xs uppercase tracking-widest text-[#596034] font-semibold">
              Curated Concept Library
            </span>
          </div>
          <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#161513] m-0">
            Architectural Interior Concepts
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#4A453D] mt-2 max-w-2xl font-light leading-relaxed">
            Explore curated design languages with harmonized color palettes, characteristic materials, and balanced furniture arrangements. Apply any concept directly to your active room.
          </p>
        </section>

        {/* Filter Pills */}
        <section className="py-6 flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {styleFilters.map((style) => {
            const active = selectedStyle === style;
            return (
              <button
                key={style}
                type="button"
                onClick={() => setSelectedStyle(style)}
                className={`text-xs font-medium px-4 py-2 rounded-full border transition-all shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#161513] text-[#F4F1EA] border-[#161513]'
                    : 'bg-white/70 text-[#161513] border-[#161513]/15 hover:border-[#161513]/30'
                }`}
              >
                {style}
              </button>
            );
          })}
        </section>

        {/* Concepts Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-2">
          {filteredConcepts.map((concept, idx) => (
            <motion.article
              key={concept.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: idx * 0.08 }}
              className="bg-white/80 rounded-3xl border border-[#161513]/10 overflow-hidden hover:border-[#B5744C]/50 hover:shadow-xl transition-all duration-300 flex flex-col group"
            >
              {/* Concept Hero Image Banner */}
              <div className="relative aspect-[16/10] overflow-hidden bg-[#161513]/5">
                <img
                  src={concept.imageUrl}
                  alt={concept.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                <div className="absolute top-4 left-4 bg-[#161513]/80 backdrop-blur-md text-[#F4F1EA] px-3.5 py-1 rounded-full text-xs font-medium">
                  {concept.style}
                </div>

                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <h2 className="font-display font-medium text-2xl text-white m-0 tracking-tight">
                    {concept.name}
                  </h2>
                  <p className="text-xs text-white/80 mt-1 line-clamp-1 font-light">
                    {concept.tagline}
                  </p>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <p className="font-sans text-xs sm:text-sm text-[#4A453D] leading-relaxed m-0 font-light">
                    {concept.description}
                  </p>

                  {/* Harmonized Palette Swatches */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#596034] mb-2">
                      Harmonized Palette
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {concept.palette.map((swatch, sIdx) => (
                        <div
                          key={sIdx}
                          className="bg-white p-2 rounded-xl border border-[#161513]/10 flex items-center gap-2"
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <div className="overflow-hidden">
                            <div className="text-[11px] font-medium text-[#161513] truncate">
                              {swatch.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#4A453D]/70">
                              {swatch.hex}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tactile Key Materials */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#596034] mb-2">
                      Key Materials
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {concept.keyMaterials.map((mat, mIdx) => (
                        <span
                          key={mIdx}
                          className="text-xs bg-[#161513]/5 text-[#161513] px-2.5 py-1 rounded-full border border-[#161513]/10"
                        >
                          {mat}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Recommended Catalog Items */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#596034] mb-1">
                      Featured Pieces
                    </div>
                    <p className="text-xs font-mono text-[#4A453D] m-0">
                      {concept.suggestedItems.join(' · ')}
                    </p>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-4 border-t border-[#161513]/10 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[#4A453D] hidden sm:inline">
                    Ideal: {concept.idealFor}
                  </span>

                  <div className="flex items-center gap-2 ml-auto">
                    {/* Apply to active room */}
                    <button
                      type="button"
                      onClick={() => handleApplyToActive(concept)}
                      className={`py-2 px-3.5 rounded-full text-xs font-sans font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                        appliedConceptId === concept.id
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-[#161513]/15 text-[#161513] hover:bg-black/5'
                      }`}
                    >
                      {appliedConceptId === concept.id ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Applied to Room</span>
                        </>
                      ) : (
                        <>
                          <Palette className="w-3.5 h-3.5 text-[#596034]" />
                          <span>Apply to Room</span>
                        </>
                      )}
                    </button>

                    {/* Start new project */}
                    <button
                      type="button"
                      onClick={() => handleCreateWithConcept(concept)}
                      className="py-2 px-4 rounded-full bg-[#161513] text-[#F4F1EA] hover:bg-[#B5744C] text-xs font-sans font-semibold transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
                    >
                      <span>New Project</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.article>
          ))}
        </section>
      </main>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}
