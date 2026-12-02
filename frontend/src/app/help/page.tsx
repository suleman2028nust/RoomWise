'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  HelpCircle,
  Compass,
  Ruler,
  Layers,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  Search,
  ArrowRight,
  BookOpen,
} from 'lucide-react';

const GUIDES = [
  {
    id: 'measuring',
    icon: Ruler,
    title: '1. Measuring Your Space',
    summary: 'Coordinate system, walls, and architectural openings.',
    content: [
      'RoomWise uses a metric coordinate system anchored at the South-West floor corner (0, 0, 0).',
      'The X-axis measures room width (East-West), and the Z-axis measures room length (North-South).',
      'When entering room measurements, input the inner wall-to-wall clearances.',
      'Doors and windows can be placed along any wall with dedicated offsets from the nearest corner.',
      'A 0.9m swing buffer is automatically enforced in front of all door openings to ensure egress.',
    ],
  },
  {
    id: 'furniture',
    icon: Layers,
    title: '2. Furniture Placement & Ergonomics',
    summary: 'Drag & drop, rotation, and circulation paths.',
    content: [
      'Items placed from the catalog appear inside the room and can be dragged across both 2D floorplan and 3D views.',
      'Click any furniture piece to select it, revealing footprint bounds, coordinates, and 45° rotation controls.',
      'For bedrooms, place the bed along the wall opposite the door and flank with bedside nightstands.',
      'Maintain at least 0.7m of walking space between beds, wardrobes, and walls.',
    ],
  },
  {
    id: 'ai-designer',
    icon: Sparkles,
    title: '3. AI Layout Generation with Groq',
    summary: 'Prompts, styles, and non-destructive proposal reviews.',
    content: [
      'RoomWise uses Groq-accelerated LLM inference (model openai/gpt-oss-120b) to propose furniture placements in ~1.8 seconds.',
      'The model receives your room geometry, opening locations, budget, design brief, and allowed catalog items.',
      'All proposals are presented in non-destructive preview mode: you can inspect the layout in 2D and 3D before choosing "Apply Design to Room".',
      'If you apply an AI proposal, a one-click "Undo" button is provided to revert to your previous room arrangement.',
    ],
  },
  {
    id: 'geometry-rules',
    icon: ShieldCheck,
    title: '4. The 6 Layout & Clearance Rules',
    summary: 'Automated geometric verification before and after layout changes.',
    content: [
      'Rule 01 — Room Boundary: Verifies all 4 corners of each furniture footprint lie inside room walls.',
      'Rule 02 — Collision Detection: Uses the Separating Axis Theorem (SAT) on oriented bounding boxes to prevent furniture overlap.',
      'Rule 03 — Door Clearance: Enforces a 0.9m clear walking box in front of door openings.',
      'Rule 04 — Window Clearance: Flags tall storage units (height > 1.0m) placed directly in front of window openings.',
      'Rule 05 — Circulation & Egress: Ensures walking corridors maintain functional clearances.',
      'Rule 06 — Item Count Limit: Enforces your selected max furniture limit (1–25 pieces) without removing existing pieces in enhance mode.',
    ],
  },
];

const FAQS = [
  {
    q: 'How does the AI choose furniture coordinates?',
    a: 'The Groq LLM receives your room dimensions, openings, and allowed catalog IDs. It is instructed to output exact footprint centers (in metres) and Y-axis rotation in radians. The backend then verifies the layout with the Separating Axis Theorem (SAT) collision engine before displaying it to you.',
  },
  {
    q: 'Can I move furniture manually after AI generates a layout?',
    a: 'Yes! Once you click "Apply Design to Room", every furniture piece becomes fully editable. You can drag items to reposition them, rotate them by 45°, or delete unwanted pieces.',
  },
  {
    q: 'Is my room data saved in the cloud or locally?',
    a: 'All projects and room layouts are saved locally in your browser using localStorage. No account or cloud sync is required, ensuring complete privacy. You can also export your projects as a .roomwise JSON backup at any time.',
  },
  {
    q: 'What happens if the AI backend is offline?',
    a: 'RoomWise includes an automatic rule-based fallback generator. If the backend is unreachable or the AI API is rate-limited, the application arranges a functional layout adhering to door clearances and boundaries without crashing.',
  },
  {
    q: 'How do I change between metric (metres) and imperial (feet)?',
    a: 'Navigate to Settings → Preferences to toggle between Metric and Imperial display units.',
  },
];

export default function HelpPage() {
  const { openStudio } = useRoomStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const filteredFaqs = FAQS.filter(
    (f) =>
      f.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.a.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header Block */}
        <section className="pb-8 border-b border-[#161513]/10">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#B5744C]" />
            <span className="font-sans text-xs uppercase tracking-widest text-[#596034] font-semibold">
              Documentation & Guides
            </span>
          </div>
          <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#161513] m-0">
            How RoomWise Works
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#4A453D] mt-2 max-w-2xl font-light leading-relaxed">
            Everything you need to know about space planning, coordinate geometry, collision detection rules, and Groq AI design proposals.
          </p>
        </section>

        {/* 4 Architectural Guides Grid */}
        <section className="py-10 grid grid-cols-1 md:grid-cols-2 gap-6">
          {GUIDES.map((guide, idx) => {
            const Icon = guide.icon;
            return (
              <motion.article
                key={guide.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className="bg-white/80 p-6 sm:p-7 rounded-3xl border border-[#161513]/10 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="w-10 h-10 rounded-2xl bg-[#161513]/5 flex items-center justify-center text-[#596034] mb-4">
                    <Icon className="w-5 h-5" />
                  </div>

                  <h2 className="font-display font-medium text-xl text-[#161513] m-0 mb-1">
                    {guide.title}
                  </h2>
                  <p className="text-xs text-[#596034] font-medium mb-4">
                    {guide.summary}
                  </p>

                  <ul className="space-y-2 text-xs text-[#4A453D] list-disc list-inside font-light leading-relaxed">
                    {guide.content.map((point, pIdx) => (
                      <li key={pIdx}>{point}</li>
                    ))}
                  </ul>
                </div>
              </motion.article>
            );
          })}
        </section>

        {/* Searchable FAQ Accordion */}
        <section id="faq" className="py-10 border-t border-[#161513]/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#596034] mb-1">
                Got Questions?
              </div>
              <h2 className="font-display font-medium text-3xl text-[#161513] m-0">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-[#161513]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search questions…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-[#161513]/15 rounded-full pl-9 pr-4 py-2 text-xs font-sans placeholder:text-[#161513]/40 focus:outline-none focus:ring-1 focus:ring-[#B5744C]"
              />
            </div>
          </div>

          <div className="bg-white/80 rounded-3xl border border-[#161513]/10 divide-y divide-[#161513]/10 overflow-hidden shadow-xs">
            {filteredFaqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={idx} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-black/[0.02]"
                  >
                    <span className="font-display font-medium text-base text-[#161513]">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#161513]/60 transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180 text-[#B5744C]' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="px-5 sm:px-6 pb-6 text-xs sm:text-sm text-[#4A453D] leading-relaxed font-light"
                      >
                        {faq.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA to test in Studio */}
        <section className="my-10 p-8 sm:p-10 rounded-3xl bg-[#161513] text-[#F4F1EA] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-xl">
          <div>
            <h2 className="font-display font-medium text-2xl sm:text-3xl text-white m-0 tracking-tight">
              Ready to experiment with your room?
            </h2>
            <p className="text-xs sm:text-sm text-white/75 mt-2 max-w-md font-light leading-relaxed">
              Launch the 2D/3D studio and experience instant collision checking and AI layout generation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openStudio()}
            className="py-3.5 px-7 rounded-full bg-[#F4F1EA] text-[#161513] hover:bg-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer transition-transform hover:scale-105 active:scale-95 shadow-lg shrink-0"
          >
            <Compass className="w-4 h-4 text-[#B5744C]" />
            <span>Launch Studio</span>
          </button>
        </section>
      </main>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}
