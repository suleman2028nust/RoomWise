'use client';

import BudgetFields from './BudgetFields';
import Image from "next/image";

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { backendUrl, configuredBackendUrl, fileToImagePayload } from '@/lib/roomwiseApi';
import { useSpeechRecognition, useSpeechSynthesis } from '@/hooks/useSpeechRecognition';
import { formatLength } from '@/lib/units';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Upload,
  X,
  Check,
  MessageSquareText,
  Lightbulb,
  Plus,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from 'lucide-react';

const QUICK_SUGGESTION_PROMPTS = [
  'Review my overall layout',
  'Check furniture orientation & flow',
  'What pieces am I missing?',
  'How can I improve lighting?',
];

export default function AIDesignerPanel() {
  const {
    room,
    openings,
    furniture,
    preferences,
    setPreferences,
    referenceImages,
    addReferenceImage,
    removeReferenceImage,
    isGenerating,
    generationError,
    proposedDesign,
    layoutOptions,
    validationReport,
    generationMeta,
    isPreviewing,
    requestAIDesign,
    applyProposedDesign,
    undoApplyDesign,
    discardProposedDesign,
    previousFurniture,
    isSuggesting,
    suggestionError,
    suggestionReport,
    suggestionMeta,
    requestAISuggestions,
    clearAISuggestions,
    addFurnitureFromCatalog,
    backendOnline,
    checkBackend,
    settings,
  } = useRoomStore();

  const [aiMode, setAiMode] = useState<'generate' | 'suggest'>('generate');
  const [chosenMode, setDesignMode] = useState<'enhance' | 'replace' | null>(null);
  const isEdit = /\b(?:add|include|place|put|insert)\s/i.test(preferences.brief)
    || (furniture.length > 0 && /\b(?:keep|preserve|move|remove|delete|rotate|recolor)\s/i.test(preferences.brief));
  const designMode = chosenMode ?? (isEdit ? 'enhance' : 'replace');
  const [readingPhotos, setReadingPhotos] = useState(false);
  const [question, setQuestion] = useState('');
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const briefVoice = useSpeechRecognition({
    onFinalResult: (spoken) => {
      const current = useRoomStore.getState().preferences.brief.trim();
      setPreferences({ brief: current ? `${current} ${spoken}` : spoken });
    },
  });

  const questionVoice = useSpeechRecognition({
    onFinalResult: (spoken) => {
      setQuestion((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
    },
  });

  const tts = useSpeechSynthesis();

  const voiceLatestRef = useRef({
    designMode,
    question,
    furnitureLen: furniture.length,
    proposedDesign,
    suggestionReport,
    tts,
  });
  useEffect(() => {
    voiceLatestRef.current = {
      designMode,
      question,
      furnitureLen: furniture.length,
      proposedDesign,
      suggestionReport,
      tts,
    };
  });

  useEffect(() => {
    type AIActionType =
      | 'generate'
      | 'suggest'
      | 'apply'
      | 'discard'
      | 'mode_generate'
      | 'mode_suggest'
      | 'mode_enhance'
      | 'mode_replace'
      | 'read'
      | 'stop_read';

    const handler = (e: Event) => {
      const action = (e as CustomEvent<AIActionType>).detail;
      if (!action) return;
      const cur = voiceLatestRef.current;
      const store = useRoomStore.getState();

      switch (action) {
        case 'generate':
          setAiMode('generate');
          store.requestAIDesign(cur.designMode);
          break;
        case 'suggest':
          setAiMode('suggest');
          store.requestAISuggestions(cur.question);
          break;
        case 'apply':
          store.applyProposedDesign();
          break;
        case 'discard':
          store.discardProposedDesign();
          break;
        case 'mode_generate':
          setAiMode('generate');
          break;
        case 'mode_suggest':
          setAiMode('suggest');
          break;
        case 'mode_enhance':
          setAiMode('generate');
          setDesignMode('enhance');
          break;
        case 'mode_replace':
          setAiMode('generate');
          setDesignMode('replace');
          break;
        case 'read': {
          const text = cur.proposedDesign?.summary ?? cur.suggestionReport?.headline ?? '';
          if (text) cur.tts.speak(text);
          break;
        }
        case 'stop_read':
          cur.tts.stop();
          break;
      }
    };

    window.addEventListener('roomwise:ai-action', handler);
    return () => window.removeEventListener('roomwise:ai-action', handler);
  }, []);

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    purpose: 'room-photo' | 'style-reference',
  ) => {
    setImageError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const projectId = useRoomStore.getState().activeProjectId;
    setReadingPhotos(true);
    for (let i = 0; i < files.length; i++) {
      if (useRoomStore.getState().referenceImages.length >= 4) {
        setImageError('You can upload up to 4 reference images.');
        break;
      }
      try {
        const payload = await fileToImagePayload(files[i]!, purpose);
        if (useRoomStore.getState().activeProjectId !== projectId) return;
        addReferenceImage(payload);
      } catch (err) {
        setImageError(err instanceof Error ? err.message : 'Error uploading image');
      }
    }
    setReadingPhotos(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const priorityBadge = (priority: 'high' | 'medium' | 'low') => {
    if (priority === 'high') return 'bg-status-red-100 text-status-red-800 border-red-200';
    if (priority === 'medium') return 'bg-status-amber-100 text-status-amber-800 border-amber-200';
    return 'bg-status-emerald-100 text-status-emerald-800 border-emerald-200';
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto pr-1 space-y-5 text-ink font-sans">
      {/* Mode Switcher: Generate Layout vs Get Suggestions */}
      {!isPreviewing && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-ink/8 rounded-xl border border-ink/10 shrink-0">
          <button
            type="button"
            onClick={() => setAiMode('generate')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              aiMode === 'generate'
                ? 'bg-solid text-[#F4F1EA] shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#DEC8A8]" />
            <span>Generate Layout</span>
          </button>
          <button
            type="button"
            onClick={() => setAiMode('suggest')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              aiMode === 'suggest'
                ? 'bg-solid text-[#F4F1EA] shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 text-clay" />
            <span>Get Suggestions</span>
          </button>
        </div>
      )}

      {/* Backend connection banner if offline */}
      {backendOnline === false && (
        <div className="bg-status-amber-50 border border-amber-200 text-status-amber-900 px-4 py-3 rounded-xl text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-status-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold m-0">Could not connect to the RoomWise backend</p>
            <p className="text-status-amber-800 m-0 mt-1">
              {configuredBackendUrl
                ? <>Check <code className="break-all">{backendUrl}/api/health</code> and confirm the backend allows this site’s origin.</>
                : ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
                  ? <>Run <code>npm run dev</code> in the backend directory.</>
                  : <>Set <code>NEXT_PUBLIC_API_URL</code> to your deployed backend URL and redeploy the frontend.</>}
            </p>
            <button
              type="button"
              onClick={() => checkBackend()}
              className="mt-2 text-xs font-semibold text-status-amber-900 underline hover:opacity-80 cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* AI Proposal Review Mode (When previewing generated layout) */}
      <AnimatePresence>
        {isPreviewing && proposedDesign && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="bg-solid text-[#F4F1EA] p-5 rounded-2xl border border-white/10 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#B5744C] animate-pulse" />
                <span className="text-xs uppercase tracking-widest text-clay font-semibold">
                  Proposal Ready
                </span>
              </div>
              <div className="flex items-center gap-2">
                {tts.isSupported && (
                  <button
                    type="button"
                    onClick={() =>
                      tts.isSpeaking
                        ? tts.stop()
                        : tts.speak(`${proposedDesign.styleName}. ${proposedDesign.summary}`)
                    }
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
                    title={tts.isSpeaking ? 'Stop reading' : 'Read summary aloud'}
                  >
                    {tts.isSpeaking ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#DEC8A8]" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#DEC8A8]" />
                    )}
                  </button>
                )}
                <span className="text-[11px] text-white/50 font-mono">
                  {generationMeta?.model || 'RoomWise AI'}
                </span>
              </div>
            </div>

            <div>
              <h3 className="font-display font-medium text-xl text-white m-0 tracking-tight">
                {proposedDesign.styleName}
              </h3>
              <p className="text-sm text-white/75 mt-1.5 leading-relaxed font-light">
                {proposedDesign.summary}
              </p>
            </div>

            <p className="text-sm">Existing {furniture.reduce((sum,f) => sum + (f.price ?? 0),0).toLocaleString()} · Additions {proposedDesign.furniture.filter(f => !furniture.some(old => old.id === f.id)).reduce((sum,f) => sum + (f.price ?? 0),0).toLocaleString()} · Proposed total {proposedDesign.furniture.reduce((sum,f) => sum + (f.price ?? 0),0).toLocaleString()} {preferences.currency}</p>
            {referenceImages.length > 0 && generationMeta && (
              <div className="space-y-2">
                <p role="status" className="text-xs leading-relaxed text-white/85">
                  Reference photos used · {generationMeta.imagesUsed} of {referenceImages.length}
                  {generationMeta.imagesUsed < referenceImages.length && ' Check unreadable photos and try a smaller JPEG or PNG.'}
                </p>
                {generationMeta.imagesUsed > 0 && (
                  <details className="rounded-lg bg-white/10 p-2 text-xs">
                    <summary className="cursor-pointer">Compare with uploaded photos</summary>
                    {referenceImages.map((img,index) => (
                      <div key={index} className="relative h-48 mt-2">
                        <Image fill unoptimized src={`data:${img.mimeType};base64,${img.data}`}
                          alt={`Uploaded room photo ${index+1}`} className="object-contain" />
                      </div>
                    ))}
                  </details>
                )}
              </div>
            )}
            {layoutOptions.length === 1 && designMode === 'replace' && generationMeta?.model.includes('Deterministic') && validationReport?.passed && <p className="text-xs text-white/70">One arrangement met the tested constraints.</p>}
            {layoutOptions.length > 1 && <label className="block text-sm">Layout alternative
              <select className="ml-2 rounded bg-surface p-1 text-ink" value={layoutOptions.indexOf(proposedDesign)} onChange={e => useRoomStore.setState({ proposedDesign: layoutOptions[Number(e.target.value)] })}>
                {layoutOptions.map((_,i) => <option key={i} value={i}>Arrangement {i + 1}</option>)}
              </select>
            </label>}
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
                        className="w-3.5 h-3.5 rounded-full border border-ink/20 shrink-0"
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
                      <span>All layout &amp; geometry checks passed</span>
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
                className="w-full bg-canvas text-ink font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 hover:bg-surface active:scale-98 transition-all cursor-pointer shadow-md"
              >
                <Check className="w-4 h-4 text-status-emerald-700" />
                <span>Apply Design to Room</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => requestAIDesign(designMode)}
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
      {previousFurniture && !isPreviewing && aiMode === 'generate' && (
        <div className="bg-[#DEC8A8]/20 border border-[#DEC8A8]/60 p-3 rounded-xl flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-ink">
            <CheckCircle2 className="w-4 h-4 text-olive" />
            <span className="font-medium">Design applied to room</span>
          </div>
          <button
            type="button"
            onClick={undoApplyDesign}
            className="text-xs font-semibold text-clay hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* MODE 1: Generate Layout Form */}
      {(!isPreviewing || !proposedDesign) && aiMode === 'generate' && (
        <div className="space-y-5">
          {/* Active Room Type & Theme summary (configured in Room Specs) */}
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-canvas border border-ink/10 text-xs">
            <div>
              <span className="font-semibold text-ink">{preferences.roomType}</span>
              <span className="mx-1.5 text-muted/50">•</span>
              <span className="text-olive font-medium">{preferences.style}</span>
            </div>
            <span className="text-[10px] text-muted/70">Edit in Room Specs</span>
          </div>

          {/* Context-Aware Mode (only shown when room already has furniture) */}
          {(
            <div>
              <label className="block text-[11px] font-semibold tracking-wider uppercase text-olive mb-1.5">
                Existing Furniture ({furniture.length} items)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDesignMode('enhance')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium text-left border transition-all cursor-pointer ${
                    designMode === 'enhance'
                      ? 'bg-solid text-[#F4F1EA] border-ink'
                      : 'bg-canvas text-ink border-ink/15 hover:border-ink/40'
                  }`}
                >
                  <div className="font-semibold">Edit this room</div>
                  <div className={`text-[10px] ${designMode === 'enhance' ? 'text-white/70' : 'text-muted'}`}>
                    Only add/edit requested items
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setDesignMode('replace')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium text-left border transition-all cursor-pointer ${
                    designMode === 'replace'
                      ? 'bg-solid text-[#F4F1EA] border-ink'
                      : 'bg-canvas text-ink border-ink/15 hover:border-ink/40'
                  }`}
                >
                  <div className="font-semibold">Design the whole room</div>
                  <div className={`text-[10px] ${designMode === 'replace' ? 'text-white/70' : 'text-muted'}`}>
                    Replace all from scratch
                  </div>
                </button>
              </div>
            </div>
          )}

          <BudgetFields value={preferences} onChange={setPreferences} />
          {/* Design Brief / Instructions */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold tracking-wider uppercase text-olive">
                Design Brief &amp; Preferences
              </label>
              <button
                type="button"
                onClick={briefVoice.toggleListening}
                disabled={!briefVoice.isSupported}
                title={
                  !briefVoice.isSupported
                    ? 'Open RoomWise on localhost in a browser with microphone support'
                    : briefVoice.isListening
                    ? 'Stop listening'
                    : 'Dictate design brief'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                  !briefVoice.isSupported
                    ? 'opacity-45 cursor-not-allowed bg-surface/50 border-ink/15 text-muted'
                    : briefVoice.isListening
                    ? 'bg-[#B5744C] text-white border-[#B5744C] cursor-pointer shadow-xs'
                    : 'bg-surface/80 text-ink border-ink/15 hover:border-[#B5744C] cursor-pointer'
                }`}
              >
                {briefVoice.isListening ? (
                  <>
                    <MicOff className="w-3 h-3" />
                    <span>{briefVoice.status ?? 'Listening…'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3 h-3 text-clay" />
                    <span>Speak</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={3}
              value={preferences.brief}
              onChange={(e) => setPreferences({ brief: e.target.value })}
              placeholder="e.g. A serene living room with a sofa facing the TV, warm lighting, and clear walkways."
              className="w-full text-xs font-sans p-3 rounded-xl border border-ink/20 bg-surface/70 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-[#B5744C] transition-all leading-relaxed"
            />
            {briefVoice.isListening && briefVoice.interimTranscript && (
              <p className="text-[11px] text-clay italic mt-1 m-0">
                “{briefVoice.interimTranscript}…”
              </p>
            )}
            {briefVoice.error && (
              <p className="text-[11px] text-status-red-600 mt-1 m-0">{briefVoice.error}</p>
            )}
          </div>

          {/* Max Furniture Pieces (1–25) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold tracking-wider uppercase text-olive">
                Max Furniture Pieces
              </label>
              <span className="text-[10px] text-muted font-mono">Limit: 1–25</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const current = preferences.maxFurnitureItems ?? 8;
                  setPreferences({ maxFurnitureItems: Math.max(1, current - 1) });
                }}
                className="w-9 h-9 rounded-xl border border-ink/20 bg-surface/70 hover:bg-surface text-sm font-medium flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Decrease max furniture"
              >
                -
              </button>
              <input
                type="number"
                min={1}
                max={25}
                value={preferences.maxFurnitureItems ?? 8}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (!Number.isFinite(raw)) return;
                  setPreferences({ maxFurnitureItems: Math.max(1, Math.min(25, Math.round(raw))) });
                }}
                className="flex-1 text-center text-xs font-mono p-2.5 rounded-xl border border-ink/20 bg-surface/70 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-[#B5744C]"
              />
              <button
                type="button"
                onClick={() => {
                  const current = preferences.maxFurnitureItems ?? 8;
                  setPreferences({ maxFurnitureItems: Math.min(25, current + 1) });
                }}
                className="w-9 h-9 rounded-xl border border-ink/20 bg-surface/70 hover:bg-surface text-sm font-medium flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Increase max furniture"
              >
                +
              </button>
            </div>
          </div>

          {/* Optional Reference Images */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold tracking-wider uppercase text-olive">
                Reference Photos ({referenceImages.length}/4)
              </label>
              <span className="text-[10px] text-muted">Up to 5 MB each</span>
            </div>
            <p className="text-xs text-muted mb-2">
              {designMode === 'enhance'
                ? 'Photo colors guide new items only. Choose “Design the whole room” for a new layout and finishes.'
                : 'Use a clear photo of this room type. The first photo guides furniture and placement. Extra photos guide the palette.'}
            </p>

            {referenceImages.length > 0 && (
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {referenceImages.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative w-14 h-14 rounded-lg overflow-hidden border border-ink/20 group"
                  >
                    <Image fill unoptimized
                      src={`data:${img.mimeType};base64,${img.data}`}
                      alt={`Reference ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeReferenceImage(idx)}
                      disabled={isGenerating}
                      aria-label={`Remove reference ${idx + 1}`}
                      className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {referenceImages.length < 4 && (
              <label className="border border-dashed border-ink/25 hover:border-[#B5744C] rounded-xl p-3 flex items-center justify-center gap-2 text-xs text-muted hover:text-ink transition-colors cursor-pointer bg-surface/40 hover:bg-surface/80">
                <Upload className="w-4 h-4 text-clay" />
                <span>{referenceImages.length ? 'Add palette reference' : 'Upload room photo'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  disabled={readingPhotos || isGenerating}
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) => handleFileUpload(e, 'room-photo')}
                  className="hidden"
                />
              </label>
            )}

            {imageError && <p className="text-[11px] text-status-red-600 mt-1 m-0">{imageError}</p>}
          </div>

          {/* Generation Error Banner */}
          {generationError && (
            <div className="bg-status-red-50 border border-red-200 text-status-red-900 p-3 rounded-xl text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-status-red-600" />
                <span>Generation Error</span>
              </div>
              <p className="m-0 text-status-red-800 leading-relaxed">{generationError}</p>
            </div>
          )}

          {/* Primary CTA: Generate AI Design */}
          <button
            type="button"
            onClick={() => requestAIDesign(designMode)}
            disabled={isGenerating || readingPhotos}
            className={`w-full py-4 px-6 rounded-full font-sans font-medium text-sm transition-all duration-300 flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
              isGenerating
                ? 'bg-[#161513]/80 text-[#F4F1EA] cursor-wait'
                : 'bg-solid text-[#F4F1EA] hover:scale-[1.02] active:scale-[0.98]'
            }`}
          >
            {isGenerating ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-[#DEC8A8]" />
                <span>Designing with RoomWise AI…</span>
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

      {/* MODE 2: Get AI Suggestions for User's Current Room */}
      {!isPreviewing && aiMode === 'suggest' && (
        <div className="space-y-4">
          <div className="bg-surface/70 p-3.5 rounded-xl border border-ink/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-olive">
                Current Room Snapshot
              </span>
              <span className="text-[11px] font-mono text-muted">
                {formatLength(room.width, settings.units)} × {formatLength(room.length, settings.units)}
              </span>
            </div>
            <p className="text-xs text-muted m-0">
              {furniture.length} furniture item{furniture.length === 1 ? '' : 's'} placed ·{' '}
              {openings.length} opening{openings.length === 1 ? '' : 's'} ({preferences.roomType})
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold tracking-wider uppercase text-olive">
                Ask the AI Designer (Optional)
              </label>
              <button
                type="button"
                onClick={questionVoice.toggleListening}
                disabled={!questionVoice.isSupported}
                title={
                  !questionVoice.isSupported
                    ? 'Open RoomWise on localhost in a browser with microphone support'
                    : questionVoice.isListening
                    ? 'Stop listening'
                    : 'Ask by voice'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                  !questionVoice.isSupported
                    ? 'opacity-45 cursor-not-allowed bg-surface/50 border-ink/15 text-muted'
                    : questionVoice.isListening
                    ? 'bg-[#B5744C] text-white border-[#B5744C] cursor-pointer shadow-xs'
                    : 'bg-surface/80 text-ink border-ink/15 hover:border-[#B5744C] cursor-pointer'
                }`}
              >
                {questionVoice.isListening ? (
                  <>
                    <MicOff className="w-3 h-3" />
                    <span>{questionVoice.status ?? 'Listening…'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3 h-3 text-clay" />
                    <span>Speak</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Are my sofa and TV positioned well? How can I improve circulation?"
              className="w-full text-xs font-sans p-3 rounded-xl border border-ink/20 bg-surface/70 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-[#B5744C] leading-relaxed"
            />
            {questionVoice.isListening && questionVoice.interimTranscript && (
              <p className="text-[11px] text-clay italic mt-1 m-0">
                “{questionVoice.interimTranscript}…”
              </p>
            )}
            {questionVoice.error && (
              <p className="text-[11px] text-status-red-600 mt-1 m-0">{questionVoice.error}</p>
            )}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {QUICK_SUGGESTION_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuestion(chip)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-surface/80 border border-ink/15 hover:border-[#B5744C] text-muted hover:text-ink transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {suggestionError && (
            <div className="bg-status-red-50 border border-red-200 text-status-red-900 p-3 rounded-xl text-xs">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-status-red-600" />
                <span>Review Error</span>
              </div>
              <p className="m-0 mt-1 text-status-red-800">{suggestionError}</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => requestAISuggestions(question)}
            disabled={isSuggesting}
            className={`w-full py-3.5 px-5 rounded-full font-sans font-medium text-sm transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer ${
              isSuggesting
                ? 'bg-[#161513]/80 text-[#F4F1EA] cursor-wait'
                : 'bg-solid text-[#F4F1EA] hover:bg-[#B5744C]'
            }`}
          >
            {isSuggesting ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin text-[#DEC8A8]" />
                <span>Analyzing Your Room…</span>
              </>
            ) : (
              <>
                <MessageSquareText className="w-4 h-4 text-[#DEC8A8]" />
                <span>Analyze &amp; Give Suggestions</span>
              </>
            )}
          </button>

          {/* Suggestions Report Output */}
          {suggestionReport && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3.5 pt-1"
            >
              {/* Score & Headline */}
              <div className="bg-solid text-[#F4F1EA] p-4 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[#DEC8A8] font-semibold">
                    Layout Review
                  </span>
                  <div className="flex items-center gap-2">
                    {tts.isSupported && (
                      <button
                        type="button"
                        onClick={() =>
                          tts.isSpeaking
                            ? tts.stop()
                            : tts.speak(
                                `Room score ${suggestionReport.overallScore.toFixed(1)} out of 10. ${suggestionReport.headline}`,
                              )
                        }
                        className="p-1 rounded-full hover:bg-white/15 text-white/75 hover:text-white cursor-pointer"
                        title={tts.isSpeaking ? 'Stop reading' : 'Read review aloud'}
                      >
                        {tts.isSpeaking ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#DEC8A8]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#DEC8A8]" />
                        )}
                      </button>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-[#B5744C] text-white font-mono text-xs font-bold">
                      {suggestionReport.overallScore.toFixed(1)} / 10
                    </span>
                    <button
                      type="button"
                      onClick={clearAISuggestions}
                      className="text-white/50 hover:text-white cursor-pointer"
                      title="Clear review"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-white/90 m-0 leading-relaxed">{suggestionReport.headline}</p>
                {suggestionMeta && (
                  <p className="text-[10px] text-white/45 font-mono m-0">{suggestionMeta.model}</p>
                )}
              </div>

              {/* Strengths */}
              {suggestionReport.strengths.length > 0 && (
                <div className="bg-status-emerald-50/80 border border-emerald-200 p-3 rounded-xl space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-status-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>What&apos;s Working Well</span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-status-emerald-900 space-y-1 m-0">
                    {suggestionReport.strengths.map((s, idx) => (
                      <li key={idx} className="leading-snug">
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Actionable Suggestions */}
              {suggestionReport.suggestions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-olive">
                    Suggestions ({suggestionReport.suggestions.length})
                  </div>
                  {suggestionReport.suggestions.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-surface/85 p-3 rounded-xl border border-ink/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">{item.title}</span>
                        <span
                          className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full border shrink-0 ${priorityBadge(
                            item.priority,
                          )}`}
                        >
                          {item.priority}
                        </span>
                      </div>
                      <p className="text-xs text-muted m-0 leading-relaxed">{item.detail}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Recommended Catalog Additions */}
              {suggestionReport.recommendedAdditions.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-olive">
                    Recommended Pieces to Add
                  </div>
                  {suggestionReport.recommendedAdditions.map((rec, idx) => (
                    <div
                      key={idx}
                      className="bg-surface/85 p-3 rounded-xl border border-ink/10 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink truncate">{rec.name}</div>
                        <p className="text-[11px] text-muted m-0 leading-snug">{rec.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addFurnitureFromCatalog(rec.catalogItemId)}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-solid hover:bg-[#B5744C] text-[#F4F1EA] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}
