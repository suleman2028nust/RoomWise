'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import AppHeader from '@/components/navigation/AppHeader';
import { Compass, FolderKanban } from 'lucide-react';
import Link from 'next/link';

export default function StudioPage() {
  const router = useRouter();
  const { isStudioOpen, openStudio, activeProjectName, room, furniture } = useRoomStore();

  // Auto-open studio overlay when visiting /studio directly for the first time
  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    openStudio();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <AppHeader />

      {/* Background page — visible if studio is closed */}
      {!isStudioOpen && (
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-xl mx-auto">
          <div className="w-16 h-16 rounded-3xl bg-solid text-[#DEC8A8] flex items-center justify-center mb-6 shadow-xl">
            <Compass className="w-8 h-8" />
          </div>

          <h1 className="font-display font-medium text-3xl sm:text-4xl text-ink tracking-tight mb-3">
            Studio Closed
          </h1>

          <p className="font-sans text-sm text-muted leading-relaxed mb-8 max-w-md">
            Your work has been saved. You were editing{' '}
            <strong className="text-ink">{activeProjectName}</strong> —{' '}
            {room.width}m × {room.length}m, {furniture.length} items.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openStudio()}
              className="px-6 py-3 rounded-full bg-solid text-[#F4F1EA] text-sm font-medium font-sans flex items-center gap-2 hover:bg-[#B5744C] transition-all cursor-pointer shadow-md"
            >
              <Compass className="w-4 h-4 text-[#DEC8A8]" />
              <span>Reopen Studio</span>
            </button>

            <Link
              href="/projects"
              className="px-5 py-3 rounded-full border border-ink/20 text-ink hover:bg-ink/5 text-sm font-medium font-sans flex items-center gap-2 transition-all text-decoration-none"
            >
              <FolderKanban className="w-4 h-4 text-olive" />
              <span>All Projects</span>
            </Link>
          </div>
        </main>
      )}

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />
    </div>
  );
}
