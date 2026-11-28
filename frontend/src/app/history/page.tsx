'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import AppHeader from '@/components/navigation/AppHeader';
import AppFooter from '@/components/navigation/AppFooter';
import RoomWiseStudio from '@/components/studio/RoomWiseStudio';
import {
  Clock,
  Sparkles,
  Plus,
  Compass,
  Palette,
  FolderKanban,
  ArrowRight,
  Layers,
  Calendar,
  CheckCircle2,
} from 'lucide-react';

export default function HistoryPage() {
  const router = useRouter();
  const { activityHistory, loadProject, openStudio, initFromStorage } = useRoomStore();

  useEffect(() => {
    useAuthStore.getState().initAuth();
    if (!useAuthStore.getState().currentUser) {
      router.replace('/');
      return;
    }
    initFromStorage();
  }, [initFromStorage, router]);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'project_created':
        return <FolderKanban className="w-4 h-4 text-[#596034]" />;
      case 'ai_generated':
        return <Sparkles className="w-4 h-4 text-[#B5744C]" />;
      case 'furniture_added':
        return <Layers className="w-4 h-4 text-[#DEC8A8]" />;
      case 'style_applied':
        return <Palette className="w-4 h-4 text-[#596034]" />;
      default:
        return <Clock className="w-4 h-4 text-[#161513]/60" />;
    }
  };

  const formatTimestamp = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#161513] flex flex-col selection:bg-[#B5744C] selection:text-[#F4F1EA]">
      <AppHeader />

      <main className="flex-1 max-w-[1000px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Header Block */}
        <section className="pb-8 border-b border-[#161513]/10">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#B5744C]" />
            <span className="font-sans text-xs uppercase tracking-widest text-[#596034] font-semibold">
              Design Audit Log
            </span>
          </div>
          <h1 className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#161513] m-0">
            Design History & Activity
          </h1>
          <p className="font-sans text-sm sm:text-base text-[#4A453D] mt-2 max-w-xl font-light leading-relaxed">
            Chronological record of room initializations, furniture placements, and AI-assisted layout generations.
          </p>
        </section>

        {/* Activity Timeline */}
        <section className="py-8">
          {activityHistory.length === 0 ? (
            <div className="py-20 text-center bg-white/50 rounded-3xl border border-dashed border-[#161513]/20 p-8">
              <Clock className="w-8 h-8 text-[#596034] mx-auto mb-3 opacity-60" />
              <h3 className="font-display font-medium text-xl text-[#161513] mb-1">
                No activity recorded yet
              </h3>
              <p className="font-sans text-xs text-[#4A453D] max-w-sm mx-auto mb-6">
                Your layout modifications and AI design proposals will be logged here automatically.
              </p>
              <Link
                href="/projects"
                className="px-5 py-2.5 rounded-full bg-[#161513] text-[#F4F1EA] text-xs font-semibold hover:bg-[#B5744C] transition-all text-decoration-none"
              >
                Go to Projects
              </Link>
            </div>
          ) : (
            <div className="relative pl-6 sm:pl-8 border-l border-[#161513]/15 space-y-6">
              {activityHistory.map((act, idx) => (
                <motion.div
                  key={act.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: idx * 0.04 }}
                  className="relative group"
                >
                  {/* Timeline Node Dot */}
                  <div className="absolute -left-[31px] sm:-left-[39px] top-1.5 w-4 h-4 rounded-full bg-[#F4F1EA] border-2 border-[#161513] flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C]" />
                  </div>

                  {/* Activity Card */}
                  <div className="bg-white/80 p-4 sm:p-5 rounded-2xl border border-[#161513]/10 hover:border-[#B5744C]/40 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-[#161513]/5 flex items-center justify-center shrink-0 mt-0.5">
                        {getActivityIcon(act.type)}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display font-medium text-base text-[#161513] m-0">
                            {act.title}
                          </h3>
                          {act.projectName && (
                            <span className="text-[11px] font-sans font-medium bg-[#161513]/5 text-[#596034] px-2 py-0.5 rounded-md">
                              {act.projectName}
                            </span>
                          )}
                        </div>
                        <p className="font-sans text-xs text-[#4A453D] mt-1 m-0 font-light leading-relaxed">
                          {act.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                      <span className="text-[11px] font-mono text-[#4A453D]/70">
                        {formatTimestamp(act.timestamp)}
                      </span>

                      {act.projectId && (
                        <button
                          type="button"
                          onClick={() => {
                            loadProject(act.projectId!);
                            openStudio();
                          }}
                          className="p-1.5 rounded-lg text-[#161513]/60 hover:text-[#161513] hover:bg-black/5 cursor-pointer transition-colors"
                          title="Open in Studio"
                        >
                          <Compass className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Fullscreen Studio Modal */}
      <RoomWiseStudio />

      <AppFooter />
    </div>
  );
}
