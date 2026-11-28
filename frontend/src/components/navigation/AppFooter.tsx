'use client';

import React from 'react';
import Link from 'next/link';

export default function AppFooter() {
  const currentYear = 2026;

  return (
    <footer className="w-full bg-[#161513] text-[#F4F1EA] border-t border-[#F4F1EA]/10 pt-16 pb-12 px-6 sm:px-8 mt-auto select-none">
      <div className="max-w-[1360px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand info */}
          <div className="md:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="font-display font-medium text-2xl tracking-tight text-[#F4F1EA]">
                  RoomWise
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#B5744C]" />
                <span className="text-[11px] font-sans uppercase tracking-widest text-[#DEC8A8] font-semibold">
                  Studio Edition
                </span>
              </div>
              <p className="font-sans text-sm text-[#F4F1EA]/70 max-w-[380px] leading-relaxed m-0 font-light">
                Architectural room planning, realistic isometric 3D visualization, and verified collision-free furniture layouts powered by AI.
              </p>
            </div>
            <div className="mt-6 text-xs text-[#DEC8A8]/60 font-mono">
              Designed with precision for residential interior planners.
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div className="flex flex-col gap-2.5 font-sans text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#596034] text-[11px] mb-1">
                Workspace
              </span>
              <Link href="/projects" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                All Projects
              </Link>
              <Link href="/studio" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                2D/3D Studio
              </Link>
              <Link href="/library" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                Design Concepts
              </Link>
              <Link href="/history" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                Design History
              </Link>
            </div>

            <div className="flex flex-col gap-2.5 font-sans text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#B5744C] text-[11px] mb-1">
                Resources
              </span>
              <Link href="/help" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                How It Works
              </Link>
              <Link href="/help#rules" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                Geometry & Clearance
              </Link>
              <Link href="/help#faq" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                Frequently Asked
              </Link>
              <Link href="/settings" className="text-[#F4F1EA]/75 hover:text-[#F4F1EA] transition-colors text-decoration-none">
                Settings & Units
              </Link>
            </div>

            <div className="flex flex-col gap-2.5 font-sans text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#DEC8A8] text-[11px] mb-1">
                Studio
              </span>
              <span className="text-[#F4F1EA]/75">No login required</span>
              <span className="text-[#F4F1EA]/75">Local storage persistence</span>
              <span className="text-[#F4F1EA]/75">Groq OSS 120B AI</span>
              <span className="text-emerald-400/90 font-mono text-[11px]">v2.0 Production Ready</span>
            </div>
          </div>
        </div>

        {/* Footer bottom bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between pt-8 text-xs text-[#F4F1EA]/50 font-sans gap-4">
          <div>
            © {currentYear} RoomWise. All rights reserved. Crafted for intuitive space planning.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-white transition-colors text-decoration-none">
              Landing Page
            </Link>
            <span>·</span>
            <Link href="/projects" className="hover:text-white transition-colors text-decoration-none">
              Projects
            </Link>
            <span>·</span>
            <Link href="/settings" className="hover:text-white transition-colors text-decoration-none">
              Preferences
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
