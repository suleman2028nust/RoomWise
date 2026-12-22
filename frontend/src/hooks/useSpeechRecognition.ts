'use client';

import { useState, useRef, useEffect, useCallback, useId, useSyncExternalStore } from 'react';
import { canCaptureLocally, listenLocally, type SpeechPhase } from '@/lib/localSpeech';

// ─── Web Speech API types (not in lib.dom.d.ts in older TS targets) ───────────

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Enable mic permission in your browser settings.';
    case 'no-speech':
      return 'No speech detected. Try speaking closer to your microphone.';
    case 'audio-capture':
      return 'No microphone was detected on this device.';
    case 'network':
      return canCaptureLocally()
        ? 'Browser speech service unavailable. Run npm run setup:speech in the RoomWise backend to enable local voice.'
        : 'Browser speech service unavailable. Open RoomWise on localhost in a browser with microphone access.';
    default:
      return 'Voice input stopped unexpectedly. Please try again.';
  }
}

export interface UseSpeechRecognitionOptions {
  lang?: string;
  continuous?: boolean;
  /**
   * Keep the mic alive permanently by restarting a fresh single-utterance
   * recognition after each result. Avoids Chrome's isFinal-delay bug in
   * continuous mode while still giving immediate command execution.
   */
  persistent?: boolean;
  onFinalResult?: (text: string) => void;
}

const subscribeSupport = () => () => {};
const serverSupport = () => false;

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { lang = 'en-US', continuous = false, persistent = false, onFinalResult } = options;

  const isSupported = useSyncExternalStore(subscribeSupport, () => canCaptureLocally() || getSpeechRecognitionCtor() !== null, serverSupport);
  const [isListening, setIsListening] = useState(false);
  const [phase, setPhase] = useState<SpeechPhase | null>(null);
  const local = useRef<AbortController | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  // ── All mutable state lives in refs so callbacks never go stale ──────────
  const instanceId       = useId();
  const instanceIdRef    = useRef(instanceId);
  const recognitionRef   = useRef<SpeechRecognitionInstance | null>(null);
  const shouldListenRef  = useRef(false);   // true = keep the mic alive
  const isStartingRef    = useRef(false);   // guard against double-start
  const restartTimer     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);  // 25s stall guard
  const pendingInterim   = useRef('');      // last interim text seen
  const lastCommit       = useRef<{ text: string; at: number } | null>(null);  // dedup guard
  const onFinalRef       = useRef(onFinalResult);
  useEffect(() => { onFinalRef.current = onFinalResult; }, [onFinalResult]);

  // ── Helper: cancel all pending timers ────────────────────────────────────
  const clearAllTimers = useCallback(() => {
    if (restartTimer.current)  { clearTimeout(restartTimer.current);  restartTimer.current  = null; }
    if (watchdogTimer.current) { clearTimeout(watchdogTimer.current); watchdogTimer.current = null; }
  }, []);

  // ── Helper: fire the callback, deduplicating rapid double-fires ──────────
  const fireCommand = useCallback((raw: string) => {
    const text = raw.replace(/[.,!?;:'"()\-]+$/, '').trim(); // strip trailing punctuation
    if (!text) return;
    const prev = lastCommit.current;
    // If the same text fired < 1 s ago (isFinal + interim both trigger), ignore second
    if (prev && prev.text.toLowerCase() === text.toLowerCase() && Date.now() - prev.at < 1000) {
      return;
    }
    lastCommit.current = { text, at: Date.now() };
    pendingInterim.current = '';
    setInterimTranscript('');
    onFinalRef.current?.(text);
  }, []);

  // Forward declaration so the closure inside startInstance can self-call
  const startInstanceRef = useRef<() => void>(() => { /* filled below */ });

  // ── Main: create + wire one recognition instance ─────────────────────────
  const startInstance = useCallback(() => {
    if (!shouldListenRef.current) return;
    if (isStartingRef.current) return;   // already launching, avoid double-start

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError('Local voice is unavailable. Run npm run setup:speech in the RoomWise backend.');
      setIsListening(false);
      shouldListenRef.current = false;
      return;
    }

    // Abort any stale instance without triggering our onend restart logic
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch { /* ignore */ }
      recognitionRef.current = null;
    }

    clearAllTimers();
    pendingInterim.current = '';
    isStartingRef.current  = true;

    const rec = new Ctor();
    rec.lang           = lang;
    rec.continuous     = false;   // ALWAYS false — single-utterance = instant isFinal
    rec.interimResults = true;    // Show text as user speaks

    // ── Watchdog: recycle the instance if silent for 25s ──────────────────
    const armWatchdog = () => {
      if (watchdogTimer.current) clearTimeout(watchdogTimer.current);
      if (!shouldListenRef.current) return;
      watchdogTimer.current = setTimeout(() => {
        if (!shouldListenRef.current) return;
        if (pendingInterim.current) fireCommand(pendingInterim.current);
        try { rec.abort(); } catch { /* ignore */ }
      }, 25000);
    };

    rec.onstart = () => {
      isStartingRef.current = false;
      setIsListening(true);
      setError(null);
      armWatchdog();
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      armWatchdog(); // any activity resets the stall watchdog

      // KEY FIX: only process results starting at event.resultIndex
      // Reading from 0 would re-process already-committed results as interim text
      let finalText   = '';
      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const piece  = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalText += piece;
        } else {
          interimText += piece;
        }
      }

      if (finalText.trim()) {
        pendingInterim.current = '';
        setInterimTranscript('');
        fireCommand(finalText);
        return;
      }

      // Interim only: show live preview and wait naturally for the user to finish speaking
      const interim = interimText.trim();
      if (interim) {
        pendingInterim.current = interim;
        setInterimTranscript(interim);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      isStartingRef.current = false;
      if (event.error === 'aborted') return;        // intentional abort
      if (event.error === 'no-speech' && shouldListenRef.current) return; // onend will restart
      // Real error — stop everything
      shouldListenRef.current = false;
      clearAllTimers();
      setError(mapSpeechError(event.error));
      setIsListening(false);
      setInterimTranscript('');
    };

    rec.onend = () => {
      isStartingRef.current = false;
      if (watchdogTimer.current) { clearTimeout(watchdogTimer.current); watchdogTimer.current = null; }

      // Flush any uncommitted interim text if the browser ended the utterance without isFinal
      const leftover = pendingInterim.current;
      pendingInterim.current = '';
      if (leftover) {
        fireCommand(leftover);
      } else {
        setInterimTranscript('');
      }

      if (!shouldListenRef.current) {
        setIsListening(false);
        return;
      }

      // Persistent: restart quickly to keep the mic alive
      if (persistent || continuous) {
        restartTimer.current = setTimeout(() => {
          restartTimer.current = null;
          if (shouldListenRef.current) startInstanceRef.current();
        }, 100);
      } else {
        shouldListenRef.current = false;
        setIsListening(false);
      }
    };

    recognitionRef.current = rec;

    try {
      rec.start();
    } catch {
      isStartingRef.current = false;
      // InvalidStateError on rapid restart — retry after a short pause
      if (shouldListenRef.current && (persistent || continuous)) {
        restartTimer.current = setTimeout(() => {
          restartTimer.current = null;
          if (shouldListenRef.current) startInstanceRef.current();
        }, 250);
        return;
      }
      shouldListenRef.current = false;
      setError('Could not start microphone. Please try again.');
      setIsListening(false);
    }
  }, [lang, continuous, persistent, clearAllTimers, fireCommand]);

  // Keep ref in sync so the closure inside can call the latest version
  useEffect(() => { startInstanceRef.current = startInstance; }, [startInstance]);

  // ── Cleanup on unmount + exclusive mic handoff ────────────────────────────
  const cancelCapture = useCallback(() => {
    shouldListenRef.current = false;
    isStartingRef.current = false;
    pendingInterim.current = '';
    clearAllTimers();
    local.current?.abort();
    local.current = null;
    const rec = recognitionRef.current;
    if (rec) {
      rec.onend = rec.onresult = rec.onerror = rec.onstart = null;
      try { rec.abort(); } catch { /* already stopped */ }
      recognitionRef.current = null;
    }
  }, [clearAllTimers]);

  const stopListening = useCallback(() => {
    cancelCapture();
    setPhase(null);
    setIsListening(false);
    setInterimTranscript('');
  }, [cancelCapture]);

  useEffect(() => {

    const onVoiceClaim = (e: Event) => {
      const claimantId = (e as CustomEvent<string>).detail;
      if (claimantId && claimantId !== instanceIdRef.current && shouldListenRef.current) {
        stopListening();
      }
    };

    window.addEventListener('roomwise:voice-claim', onVoiceClaim);
    window.addEventListener('pagehide', stopListening);
    return () => {
      window.removeEventListener('roomwise:voice-claim', onVoiceClaim);
      window.removeEventListener('pagehide', stopListening);
      cancelCapture();
    };
  }, [cancelCapture,stopListening]);

  // ── Public API ────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    if (shouldListenRef.current) return;
    // Release any other active SpeechRecognition instance across the app
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('roomwise:voice-claim', { detail: instanceIdRef.current }));
    }
    setError(null);
    setInterimTranscript('');
    pendingInterim.current  = '';
    lastCommit.current      = null;
    shouldListenRef.current = true;
    if (canCaptureLocally() && /^en\b/i.test(lang)) {
      const controller = new AbortController();
      local.current = controller;
      setIsListening(true);
      setPhase('starting');
      void listenLocally({
        signal:controller.signal, persistent:persistent || continuous,
        onPhase:setPhase, onResult:fireCommand,
        onEnd: message => {
          if (controller.signal.aborted) return;
          stopListening();
          if (message) setError(message);
        },
        onUnavailable: () => {
          controller.abort();
          local.current = null;
          setPhase(null);
          startInstanceRef.current();
        },
      });
    } else {
      startInstanceRef.current();
    }
  }, [continuous,fireCommand,lang,persistent,stopListening]);

  const toggleListening = useCallback(() => {
    if (isListening || shouldListenRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isSupported,
    isListening,
    phase,
    status: phase === 'starting' ? 'Starting microphone…' : phase === 'processing' ? 'Transcribing locally…'
      : phase === 'speaking' ? 'Hearing speech…' : phase === 'listening' ? 'Listening locally…' : null,
    interimTranscript,
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
    toggleListening,
  };
}

// ── Speech Synthesis (TTS) hook ───────────────────────────────────────────────
export function useSpeechSynthesis() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const isSupported = useSyncExternalStore(subscribeSupport, () => typeof window !== 'undefined' && 'speechSynthesis' in window, serverSupport);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  return { isSupported, isSpeaking, speak, stop };
}
