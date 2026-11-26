'use client';

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { fileToImagePayload } from '@/lib/roomwiseApi';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Upload,
  X,
  Check,
  ChevronRight,
  Info,
  DollarSign,
  Palette,
} from 'lucide-react';

const ROOM_STYLES = [
  'Warm Minimalist',
  'Modern Contemporary',
  'Natural Scandinavian',
  'Japandi',
  'Industrial Loft',
  'Mid-Century Modern',
];

const ROOM_TYPES = ['Bedroom', 'Living room', 'Study / Home Office', 'Kids room'];

export default function AIDesignerPanel() {
  const {
    preferences,
    setPreferences,
    referenceImages,
    addReferenceImage,
    removeReferenceImage,
    isGenerating,
    generationError,
    proposedDesign,
    validationReport,
    generationMeta,
    isPreviewing,
    requestAIDesign,
    applyProposedDesign,
    undoApplyDesign,
    discardProposedDesign,
    previousFurniture,
    backendOnline,
    checkBackend,
  } = useRoomStore();

  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, purpose: 'room-photo' | 'style-reference') => {
    setImageError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      if (referenceImages.length >= 4) {
        setImageError('You can upload up to 4 reference images.');
        break;
      }
      try {
        const payload = await fileToImagePayload(files[i]!, purpose);
        addReferenceImage(payload);
      } catch (err) {
        setImageError(err instanceof Error ? err.message : 'Error uploading image');
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto pr-1 space-y-6 text-[#161513] font-sans">
      {/* Backend connection banner if offline */}
      {backendOnline === false && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold m-0">Backend not detected on localhost:3001</p>
            <p className="text-amber-800 m-0 mt-1">
              Run <code className="bg-amber-100 px-1 py-0.5 rounded">npm run dev</code> in the backend directory.
            </p>
            <button
              type="button"
              onClick={() => checkBackend()}
              className="mt-2 text-xs font-semibold text-amber-900 underline hover:opacity-80 cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* AI Proposal Review Mode (When previewing) */}
      <AnimatePresence>
        {isPreviewing && proposedDesign && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="bg-[#161513] text-[#F4F1EA] p-5 rounded-2xl border border-white/10 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#B5744C] animate-pulse" />
                <span className="text-xs uppercase tracking-widest text-[#B5744C] font-semibold">
                  Proposal Ready
                </span>
              </div>
              <span className="text-[11px] text-white/50 font-mono">
                {generationMeta?.model || 'Groq'}
              </span>
            </div>

            <div>
              <h3 className="font-display font-medium text-xl text-white m-0 tracking-tight">
                {proposedDesign.styleName}
              </h3>
              <p className="text-sm text-white/75 mt-1.5 leading-relaxed font-light">
                {proposedDesign.summary}
              </p>
            </div>

            {/* Proposed Color Palette */}
            {proposedDesign.palette.length > 0 && (
              <div>
                <div className="text-[11px] uppercase tracking-wider text-white/60 mb-2 font-medium">
                  Harmonized Palette
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {proposedDesign.palette.map((swatch, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-full text-xs border border-white/10"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span className="text-[11px] text-white/90">{swatch.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Validation Feedback */}
            {validationReport && (
              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  validationReport.passed
                    ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 font-medium mb-1">
                  {validationReport.passed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>All 6 layout & geometry checks passed</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                      <span>Geometry notice ({validationReport.issues.length})</span>
                    </>
                  )}
                </div>

                {validationReport.issues.length > 0 && (
                  <ul className="list-disc list-inside mt-2 space-y-1 text-[11px] text-white/80">
                    {validationReport.issues.map((issue, idx) => (
                      <li key={idx} className="leading-tight">
                        {issue}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Design Notes */}
            {proposedDesign.designNotes.length > 0 && (
              <div className="space-y-1 text-xs text-white/70">
                <div className="text-[11px] uppercase tracking-wider text-white/50 font-medium">
                  Designer Notes
                </div>
                <ul className="space-y-1 pl-3 border-l border-white/15">
                  {proposedDesign.designNotes.map((note, idx) => (
                    <li key={idx} className="leading-snug">
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action Buttons: Apply Design vs Discard */}
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={applyProposedDesign}
                className="w-full bg-[#F4F1EA] text-[#161513] font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 hover:bg-white active:scale-98 transition-all cursor-pointer shadow-md"
              >
                <Check className="w-4 h-4 text-emerald-700" />
                <span>Apply Design to Room</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={requestAIDesign}
                  disabled={isGenerating}
                  className="bg-white/10 hover:bg-white/15 text-white py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>

                <button
                  type="button"
                  onClick={discardProposedDesign}
                  className="bg-white/5 hover:bg-white/10 text-white/80 hover:text-white py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Undo Applied Layout Banner */}
      {previousFurniture && !isPreviewing && (
        <div className="bg-[#DEC8A8]/20 border border-[#DEC8A8]/60 p-3 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[#161513]">
            <CheckCircle2 className="w-4 h-4 text-[#596034]" />
            <span className="font-medium">Design applied to room</span>
          </div>
          <button
            type="button"
            onClick={undoApplyDesign}
            className="text-xs font-semibold text-[#B5744C] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Main Generation Form (Visible when not reviewing proposal) */}
      {(!isPreviewing || !proposedDesign) && (
        <div className="space-y-5">
          {/* Room Type Selector */}
          <div>
            <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#596034] mb-2">
              Room Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ROOM_TYPES.map((type) => {
                const isSelected = preferences.roomType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setPreferences({ roomType: type })}
                    className={`py-2 px-3 rounded-xl text-xs font-medium text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#161513] text-[#F4F1EA] border-[#161513] shadow-sm'
                        : 'bg-[#F4F1EA] text-[#161513] border-[#161513]/15 hover:border-[#161513]/40'
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interior Style */}
          <div>
            <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#596034] mb-2">
              Interior Style
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ROOM_STYLES.map((style) => {
                const isSelected = preferences.style === style;
                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setPreferences({ style })}
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium text-left border transition-all cursor-pointer truncate ${
                      isSelected
                        ? 'bg-[#161513] text-[#F4F1EA] border-[#161513] shadow-sm'
                        : 'bg-[#F4F1EA] text-[#161513] border-[#161513]/15 hover:border-[#161513]/40'
                    }`}
                  >
                    {style}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Design Brief / Instructions */}
          <div>
            <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#596034] mb-2">
              Design Brief & Preferences
            </label>
            <textarea
              rows={3}
              value={preferences.brief}
              onChange={(e) => setPreferences({ brief: e.target.value })}
              placeholder="e.g. A serene master bedroom for two. Keep bedside paths clear, maximize window light, and include a quiet reading corner."
              className="w-full text-xs font-sans p-3 rounded-xl border border-[#161513]/20 bg-white/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B5744C] transition-all leading-relaxed"
            />
          </div>

          {/* Budget & Max Items */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#596034] mb-1.5">
                Target Budget
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={preferences.budget ?? ''}
                  onChange={(e) => setPreferences({ budget: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="350000"
                  className="w-full text-xs font-mono p-2.5 pl-7 rounded-xl border border-[#161513]/20 bg-white/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B5744C]"
                />
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-sans text-black/50">
                  $
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold tracking-wider uppercase text-[#596034] mb-1.5">
                Max Furniture
              </label>
              <select
                value={preferences.maxFurnitureItems ?? 8}
                onChange={(e) => setPreferences({ maxFurnitureItems: Number(e.target.value) })}
                className="w-full text-xs font-sans p-2.5 rounded-xl border border-[#161513]/20 bg-white/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B5744C] cursor-pointer"
              >
                <option value={4}>4 pieces (Essential)</option>
                <option value={6}>6 pieces (Balanced)</option>
                <option value={8}>8 pieces (Full set)</option>
                <option value={10}>10 pieces (Generous)</option>
              </select>
            </div>
          </div>

          {/* Optional Reference Images */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold tracking-wider uppercase text-[#596034]">
                Reference Photos ({referenceImages.length}/4)
              </label>
              <span className="text-[10px] text-[#4A453D]">Optional context</span>
            </div>

            {/* Thumbnails */}
            {referenceImages.length > 0 && (
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {referenceImages.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#161513]/20 group"
                  >
                    <img
                      src={`data:${img.mimeType};base64,${img.data}`}
                      alt={`Reference ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeReferenceImage(idx)}
                      className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {referenceImages.length < 4 && (
              <label className="border border-dashed border-[#161513]/25 hover:border-[#B5744C] rounded-xl p-3 flex items-center justify-center gap-2 text-xs text-[#4A453D] hover:text-[#161513] transition-colors cursor-pointer bg-white/40 hover:bg-white/80">
                <Upload className="w-4 h-4 text-[#B5744C]" />
                <span>Upload room photo or style moodboard</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) => handleFileUpload(e, 'room-photo')}
                  className="hidden"
                />
              </label>
            )}

            {imageError && (
              <p className="text-[11px] text-red-600 mt-1 m-0">{imageError}</p>
            )}
          </div>

          {/* Generation Error Banner */}
          {generationError && (
            <div className="bg-red-50 border border-red-200 text-red-900 p-3 rounded-xl text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>Generation Error</span>
              </div>
              <p className="m-0 text-red-800 leading-relaxed">{generationError}</p>
            </div>
          )}

          {/* Primary CTA: Generate AI Design */}
          <button
            type="button"
            onClick={requestAIDesign}
            disabled={isGenerating}
            className={`w-full py-4 px-6 rounded-full font-sans font-medium text-sm transition-all duration-300 flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
              isGenerating
                ? 'bg-[#161513]/80 text-[#F4F1EA] cursor-wait'
                : 'bg-[#161513] text-[#F4F1EA] hover:scale-[1.02] active:scale-[0.98]'
            }`}
          >
            {isGenerating ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-[#DEC8A8]" />
                <span>Arranging with Grok AI…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#DEC8A8]" />
                <span>Generate AI Design</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
