'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { Mic, MicOff, HelpCircle, X, AlertTriangle } from 'lucide-react';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { executeVoiceCommandAction, VoiceConfirmRequest } from '@/lib/voiceExecutor';

export type ProjectsVoiceAction =
  | { type: 'FILTER'; roomType: string }
  | { type: 'SEARCH'; query: string }
  | { type: 'VIEW'; viewMode: 'grid' | 'list' }
  | { type: 'OPEN_CREATE' }
  | { type: 'DELETE_PROJECT'; id: string; name: string }
  | { type: 'RENAME_PROJECT'; id: string; name: string; newName: string };

export default function GlobalVoiceControl() {
  const router = useRouter();
  const pathname = usePathname();
  const reducedMotion = useRoomStore((s) => s.settings.reducedMotion);
  const isStudioOpen = useRoomStore((s) => s.isStudioOpen);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  /** Set when a destructive voice command is requested — shows the global confirm modal */
  const [pendingConfirm, setPendingConfirm] = useState<VoiceConfirmRequest | null>(null);

  const showNotice = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  /** Any component (e.g. Studio's voice button) can dispatch these events to trigger the global confirm modal. */
  useEffect(() => {
    const onDeleteEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ id: string; name: string }>).detail;
      if (detail) setPendingConfirm({ kind: 'delete-project', ...detail });
    };
    const onConfirmEvent = (e: Event) => {
      const detail = (e as CustomEvent<VoiceConfirmRequest>).detail;
      if (detail) setPendingConfirm(detail);
    };
    window.addEventListener('roomwise:voice-delete-project', onDeleteEvent);
    window.addEventListener('roomwise:voice-confirm', onConfirmEvent);
    return () => {
      window.removeEventListener('roomwise:voice-delete-project', onDeleteEvent);
      window.removeEventListener('roomwise:voice-confirm', onConfirmEvent);
    };
  }, []);

  const voice = useSpeechRecognition({
    persistent: true,
    onFinalResult: (spoken) =>
      executeVoiceCommandAction(spoken, {
        pathname,
        navigate: (p) => router.push(p),
        showNotice,
        stopListening: () => voice.stopListening(),
        onRequestConfirm: (req) => setPendingConfirm(req),
      }),
  });

  // Turn off header voice button when navigating to another page or opening Studio
  useEffect(() => {
    if (isStudioOpen) {
      voice.stopListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudioOpen]);

  return (
    <>
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => {
            setShowHelp(false);
            voice.toggleListening();
          }}
          disabled={!voice.isSupported}
          title={
            !voice.isSupported
              ? 'Open RoomWise on localhost in a browser with microphone support'
              : voice.isListening
              ? 'Stop voice command'
              : 'Voice Assistant (navigate, create rooms, change units, edit studio)'
          }
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-sans font-medium transition-all ${
            !voice.isSupported
              ? 'opacity-45 cursor-not-allowed bg-white/60 border-[#161513]/10 text-[#4A453D]'
              : voice.isListening
              ? 'bg-[#B5744C] text-white border-[#B5744C] cursor-pointer shadow-sm'
              : 'bg-white/75 hover:bg-white border-[#161513]/10 text-[#161513] cursor-pointer'
          }`}
        >
          {voice.isListening ? (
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
          onClick={() => setShowHelp((v) => !v)}
          className="ml-0.5 p-1.5 rounded-full text-[#4A453D] hover:text-[#161513] hover:bg-black/5 cursor-pointer"
          title="Voice command guide"
          aria-label="Voice command guide"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        {showHelp && (
          <div className="absolute right-0 top-11 z-50 w-80 bg-[#161513] text-[#F4F1EA] rounded-2xl p-4 shadow-2xl border border-white/10 text-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#DEC8A8] uppercase tracking-wider text-[11px]">
                Voice Commands
              </span>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold">Navigation &amp; Voice</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Go to projects / settings / help&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Open studio&quot; / &quot;Close studio&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Scroll up / down / top&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Stop listening&quot; / &quot;Log out&quot;</span></li>
              </ul>
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold pt-1">Projects</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Create a new bedroom / kitchen&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Open [project name]&quot; / &quot;View [name]&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Duplicate / Favorite / Export [name]&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Rename [name] to [new name]&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Delete [project name]&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Show bedrooms&quot; / &quot;List view&quot;</span></li>
              </ul>
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold pt-1">Studio &amp; Furniture</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Add chair / sofa / curtains / lamp&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Select sofa&quot; / &quot;Next item&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Move left / to left wall / corner&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Rotate 90&quot; / &quot;Scale up&quot; / &quot;Center&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Duplicate&quot; / &quot;Delete&quot; / &quot;Reset room&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Switch to 2D / 3D&quot; / &quot;Add door&quot;</span></li>
              </ul>
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold pt-1">Colors &amp; Themes</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Change wall color to sage&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Change chair color to navy&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Change theme&quot; / &quot;Apply Japandi&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Marble floor&quot; / &quot;Brick wall&quot;</span></li>
              </ul>
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold pt-1">AI Designer</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Generate design&quot; / &quot;Get suggestions&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Apply design&quot; / &quot;Discard&quot; / &quot;Undo&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Read feedback&quot; / &quot;Budget 3000&quot;</span></li>
              </ul>
              <p className="text-[10px] uppercase tracking-widest text-white/40 font-semibold pt-1">Settings</p>
              <ul className="space-y-1 text-[11px] text-white/85 m-0 p-0 list-none">
                <li><span className="text-[#DEC8A8] font-mono">&quot;Use imperial / metric&quot; / &quot;Currency PKR&quot;</span></li>
                <li><span className="text-[#DEC8A8] font-mono">&quot;Open profile / preferences / data&quot;</span></li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Floating Voice Status Pill */}
      {(voice.isListening || voice.error || feedback) && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] pointer-events-none">
          <div
            className={`px-4 py-2 rounded-full shadow-xl border text-xs font-sans flex items-center gap-2 backdrop-blur-md ${
              voice.error || feedback?.ok === false
                ? 'bg-red-950/90 text-red-100 border-red-400/30'
                : 'bg-[#161513]/92 text-[#F4F1EA] border-white/15'
            }`}
          >
            <Mic
              className={`w-3.5 h-3.5 text-[#B5744C] ${
                voice.isListening && !reducedMotion ? 'animate-pulse' : ''
              }`}
            />
            <span>
              {voice.isListening && voice.interimTranscript
                ? `"${voice.interimTranscript}…"`
                : voice.error || (voice.phase && voice.phase !== 'listening')
                ? voice.error || voice.status
                : feedback
                ? feedback.text
                : voice.isListening
                ? voice.status ?? 'Listening for a command…'
                : voice.error}
            </span>
          </div>
        </div>
      )}

      {/* ── Global Confirmation Modal for Destructive Voice Actions (portaled above Studio & Header) ── */}
      {pendingConfirm && typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const modalCopy = {
              'delete-project': {
                title: 'Delete Project?',
                body: (
                  <>
                    Voice command requested deletion of{' '}
                    <strong className="text-[#161513]">
                      &ldquo;{pendingConfirm.kind === 'delete-project' ? pendingConfirm.name : ''}&rdquo;
                    </strong>
                    . This will permanently remove its layout, furniture, and dimensions from local storage.
                  </>
                ),
                confirmLabel: 'Confirm Delete',
                onConfirm: () => {
                  if (pendingConfirm.kind !== 'delete-project') return;
                  useRoomStore.getState().deleteProject(pendingConfirm.id);
                  showNotice(true, `Deleted "${pendingConfirm.name}"`);
                },
              },
              'reset-room': {
                title: 'Reset Room?',
                body: 'Voice command requested resetting this room. All placed furniture and openings will be cleared.',
                confirmLabel: 'Reset Room',
                onConfirm: () => {
                  useRoomStore.getState().resetProject();
                  showNotice(true, 'Room reset');
                },
              },
              'clear-workspace': {
                title: 'Clear All Local Data?',
                body: 'Voice command requested clearing your entire local workspace, including all saved projects and settings.',
                confirmLabel: 'Clear Workspace',
                onConfirm: () => {
                  useRoomStore.getState().clearAllLocalData();
                  showNotice(true, 'Cleared local workspace');
                },
              },
              logout: {
                title: 'Sign Out?',
                body: 'Voice command requested signing out of your RoomWise account.',
                confirmLabel: 'Sign Out',
                onConfirm: () => {
                  useAuthStore.getState().logout();
                  voice.stopListening();
                  router.push('/');
                  showNotice(true, 'Signed out');
                },
              },
            }[pendingConfirm.kind];

            return (
              <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                <div className="bg-[#F4F1EA] text-[#161513] w-full max-w-sm rounded-3xl border border-red-200 shadow-2xl p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5 text-red-500" />
                    </span>
                    <div>
                      <h3 className="font-display font-medium text-lg text-red-950 m-0 leading-snug">
                        {modalCopy.title}
                      </h3>
                      <p className="text-xs text-[#4A453D] mt-1 leading-relaxed m-0">
                        {modalCopy.body}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPendingConfirm(null)}
                      className="py-2 px-4 rounded-xl border border-[#161513]/20 text-xs font-medium hover:bg-black/5 cursor-pointer transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        modalCopy.onConfirm();
                        setPendingConfirm(null);
                      }}
                      className="py-2 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors shadow-md"
                    >
                      {modalCopy.confirmLabel}
                    </button>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body,
        )}
    </>
  );
}
