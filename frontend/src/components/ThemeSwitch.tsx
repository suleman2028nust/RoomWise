'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { useRoomStore } from '@/store/roomStore';

const key = 'roomwise-theme';
let pending: ViewTransition | undefined;
let targetDark = false;

function applyTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function ThemeSync() {
  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    function sync() {
      let preference;
      try { preference = localStorage.getItem(key); } catch { return; }
      applyTheme(preference ? preference === 'dark' : system.matches);
    }
    function storage(event: StorageEvent) {
      if (!event.key || event.key === key) sync();
    }
    system.addEventListener('change', sync);
    window.addEventListener('storage', storage);
    return () => {
      system.removeEventListener('change', sync);
      window.removeEventListener('storage', storage);
    };
  }, []);
  return null;
}

export default function ThemeSwitch() {
  function toggle() {
    const dark = pending ? !targetDark : document.documentElement.dataset.theme !== 'dark';
    targetDark = dark;
    const reduce = useRoomStore.getState().settings.reducedMotion ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pending?.skipTransition();
    if (!reduce && document.startViewTransition) {
      const transition = document.startViewTransition(() => {
        if (pending === transition) applyTheme(dark);
      });
      pending = transition;
      void transition.ready.catch(() => {}); // A second click can interrupt the capture.
      void transition.finished.then(() => {
        if (pending === transition) pending = undefined;
      });
    } else {
      pending = undefined;
      applyTheme(dark);
    }
    try { localStorage.setItem(key, dark ? 'dark' : 'light'); } catch { /* Private session */ }
  }
  return (
    <button type="button" onClick={toggle} title="Switch light or dark mode"
      className="theme-switch grid size-9 shrink-0 place-items-center rounded-full border border-current/20 hover:bg-current/10 cursor-pointer">
      <span className="to-dark"><Moon size={16}/><span className="sr-only">Switch to dark mode</span></span>
      <span className="to-light"><Sun size={17}/><span className="sr-only">Switch to light mode</span></span>
    </button>
  );
}
