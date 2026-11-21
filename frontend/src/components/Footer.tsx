"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

const LETTERS = ["R", "o", "o", "m", "W", "i", "s", "e"];

export default function Footer() {
  const footerRef = useRef<HTMLElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);

  const [animating, setAnimating] = useState(false);
  const [waveKey, setWaveKey] = useState(0);

  useEffect(() => {
    let hasPlayedThisEntry = false;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            // Scrolled into view: trigger once
            if (!hasPlayedThisEntry) {
              hasPlayedThisEntry = true;
              setAnimating(true);
              setWaveKey((k) => k + 1);
            }
          } else {
            // Scrolled out of view: reset so it can trigger again on next visit
            hasPlayedThisEntry = false;
            setAnimating(false);
          }
        });
      },
      { threshold: 0.25 }
    );

    if (watermarkRef.current) {
      observer.observe(watermarkRef.current);
    }

    return () => observer.disconnect();
  }, []);

  const triggerWave = () => {
    if (!animating) {
      setAnimating(true);
      setWaveKey((k) => k + 1);
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer
      ref={footerRef}
      className="w-full bg-[#161513] text-[#F4F1EA] px-[clamp(20px,4vw,56px)] pt-20 pb-12 border-t border-[#F4F1EA]/10 select-none overflow-hidden relative"
    >
      {/* CSS Keyframes for GPU-accelerated smooth yellow light wave */}
      <style>{`
        @keyframes yellowGlowWave {
          0% {
            color: rgba(244, 241, 234, 0.08);
            text-shadow: none;
            transform: translateY(0px) scale(1);
          }
          32% {
            color: #FEF08A;
            text-shadow: 0 0 25px rgba(250, 204, 21, 0.95), 0 0 50px rgba(245, 158, 11, 0.75), 0 0 85px rgba(217, 119, 6, 0.45);
            transform: translateY(-4px) scale(1.05);
          }
          65% {
            color: rgba(254, 240, 138, 0.4);
            text-shadow: 0 0 15px rgba(250, 204, 21, 0.35);
            transform: translateY(-1px) scale(1.01);
          }
          100% {
            color: rgba(244, 241, 234, 0.08);
            text-shadow: none;
            transform: translateY(0px) scale(1);
          }
        }
      `}</style>

      <div className="max-w-[1240px] mx-auto">
        {/* Footer Top Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 pb-20 border-b border-[#F4F1EA]/15"
        >
          {/* Brand Info */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="font-display text-[32px] font-medium leading-none mb-4 tracking-tight">
                RoomWise
              </div>
              <p className="font-sans text-[15px] leading-[1.6] text-[#F4F1EA]/75 max-w-[360px] m-0">
                An intelligent home décor assistant. Plan, visualise and refine your room before you spend on furniture.
              </p>
            </div>
          </div>

          {/* Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 gap-8 sm:gap-12 md:pl-8">
            {/* Column 1: Explore */}
            <div className="flex flex-col gap-3 font-sans">
              <div className="text-xs font-semibold tracking-[0.16em] uppercase text-[#6B7048] mb-1">
                EXPLORE
              </div>
              <a
                href="#story"
                className="text-[14px] text-[#F4F1EA]/80 hover:text-[#F4F1EA] transition-colors"
              >
                Scroll story
              </a>
              <a
                href="#how"
                className="text-[14px] text-[#F4F1EA]/80 hover:text-[#F4F1EA] transition-colors"
              >
                How it works
              </a>
              <a
                href="#features"
                className="text-[14px] text-[#F4F1EA]/80 hover:text-[#F4F1EA] transition-colors"
              >
                Features
              </a>
              <a
                href="#faq"
                className="text-[14px] text-[#F4F1EA]/80 hover:text-[#F4F1EA] transition-colors"
              >
                Questions
              </a>
            </div>

            {/* Column 2: Start */}
            <div className="flex flex-col gap-3 font-sans">
              <div className="text-xs font-semibold tracking-[0.16em] uppercase text-[#B5744C] mb-1">
                START
              </div>
              <a
                href="#cta"
                className="text-[14px] text-[#F4F1EA] font-medium hover:underline focus-visible:ring-2 focus-visible:ring-[#F4F1EA] rounded"
              >
                Start Designing
              </a>
              <span className="text-xs text-[#F4F1EA]/75">
                The studio opens soon.
              </span>
            </div>
          </div>
        </motion.div>

        {/* Large Name with Smooth GPU-accelerated Yellow Light Wave */}
        <div
          ref={watermarkRef}
          role="button"
          tabIndex={0}
          aria-label="Illuminate RoomWise watermark"
          onClick={triggerWave}
          onMouseEnter={triggerWave}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              triggerWave();
            }
          }}
          className="relative w-full py-12 md:py-20 text-center select-none overflow-hidden cursor-pointer focus-visible:ring-2 focus-visible:ring-[#F4F1EA]/30 rounded-2xl"
        >
          {/* Letter by Letter Large Name */}
          <div
            key={waveKey}
            className="font-display font-medium text-[clamp(72px,14.5vw,224px)] leading-[0.88] tracking-[-0.03em] whitespace-nowrap inline-flex justify-center items-center w-full relative z-10"
          >
            {LETTERS.map((char, index) => {
              return (
                <span
                  key={index}
                  onAnimationEnd={() => {
                    if (index === LETTERS.length - 1) {
                      setAnimating(false);
                    }
                  }}
                  style={{
                    color: "rgba(244, 241, 234, 0.08)",
                    willChange: "transform, color, text-shadow",
                    animation: animating
                      ? `yellowGlowWave 0.85s cubic-bezier(0.22, 1, 0.36, 1) ${index * 0.1}s forwards`
                      : "none",
                  }}
                  className="inline-block select-none"
                >
                  {char}
                </span>
              );
            })}
          </div>
        </div>

        {/* Footer Bottom Bar (clean, no unsplash line, only Back to top) */}
        <div className="flex items-center justify-end pt-8 border-t border-[#F4F1EA]/10 font-sans text-xs text-[#F4F1EA]/60">
          <button
            type="button"
            onClick={scrollToTop}
            className="hover:text-[#F4F1EA] transition-colors cursor-pointer flex items-center gap-1.5 p-1 bg-transparent border-0 text-inherit focus-visible:ring-2 focus-visible:ring-[#F4F1EA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161513] rounded"
          >
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
