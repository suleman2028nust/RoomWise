'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useRoomStore } from '@/store/roomStore';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import AppHeader from '@/components/navigation/AppHeader';
import { Compass, ArrowLeft, Plus, FolderKanban } from 'lucide-react';
import Link from 'next/link';

export default function StudioPage() {
  const router = useRouter();
  const { isStudioOpen, openStudio, activeProjectName, room, furniture } = useRoomStore();

  useEffect(() => {
    // Automatically open the studio environment when navigating directly to /studio
    if (!isStudioOpen) {
      openStudio();
    }
  }, [isStudioOpen, openStudio]);

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col">
      <AppHeader />

      {/* Fallback screen if studio dialog is closed while on /studio route */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-xl mx-auto">
        <div className="w-16 h-16 rounded-3xl bg-[#161513] text-[#DEC8A8] flex items-center justify-center mb-6 shadow-xl">
          <Compass className="w-8 h-8 animate-pulse" />
        </div>

        <h1 className="font-display font-medium text-3xl sm:text-4xl text-[#161513] tracking-tight mb-3">
          RoomWise 2D/3D Studio
        </h1>

        <p className="font-sans text-sm text-[#4A453D] leading-relaxed mb-8 max-w-md">
          Currently editing <strong className="text-[#161513]">{activeProjectName}</strong> ({room.width}m × {room.length}m, {furniture.length} items).
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openStudio()}
            className="px-6 py-3 rounded-full bg-[#161513] text-[#F4F1EA] text-sm font-medium font-sans flex items-center gap-2 hover:bg-[#B5744C] transition-all cursor-pointer shadow-md"
          >
            <Compass className="w-4 h-4 text-[#DEC8A8]" />
            <span>Launch Studio Canvas</span>
          </button>

          <Link
            href="/projects"
            className="px-5 py-3 rounded-full border border-[#161513]/20 text-[#161513] hover:bg-black/5 text-sm font-medium font-sans flex items-center gap-2 transition-all text-decoration-none"
          >
            <FolderKanban className="w-4 h-4 text-[#596034]" />
            <span>View All Projects</span>
          </Link>
        </div>
      </main>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />
    </div>
  );
}
