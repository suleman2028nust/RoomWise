"use client";

import Image from "next/image";

import { useRef, useState } from "react";
import { motion } from "framer-motion";

const IMAGE_URL =
  "https://images.unsplash.com/photo-1562438668-bcf0ca6578f0?crop=entropy&cs=srgb&fm=jpg&ixlib=rb-4.1.0&q=85&w=2400";

export default function BeforeAfterSlider() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sliderPos, setSliderPos] = useState<number>(50);

  const updatePosition = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setSliderPos(pos);
  };

  return (
    <section
      id="how"
      className="w-full bg-[#F4F1EA] text-[#161513] px-[clamp(20px,4vw,56px)] py-[clamp(72px,12vh,120px)] border-t border-[#161513]/10"
    >
      <div className="max-w-[1240px] mx-auto">
        {/* Header Block */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mb-12 max-w-[800px]"
        >
          <div className="font-sans text-[12px] font-semibold tracking-[0.16em] uppercase text-[#596034] mb-3">
            SEE IT BEFORE IT’S BOUGHT
          </div>
          <h2 className="font-display font-medium text-[clamp(29px,4.4vw,58px)] leading-[1.02] tracking-[-0.03em] text-[#161513] m-0">
            Drag across to turn the plan into the finished room.
          </h2>
        </motion.div>

        {/* Interactive Before/After Comparison Slider */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 30 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          ref={containerRef}
          role="slider"
          tabIndex={0}
          aria-label="Drag across to compare wireframe and finished room"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(sliderPos)}
          aria-valuetext={`${Math.round(sliderPos)}% finished room, ${Math.round(100 - sliderPos)}% wireframe blueprint`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updatePosition(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons) updatePosition(e.clientX);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setSliderPos((p) => Math.max(0, p - 5));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setSliderPos((p) => Math.min(100, p + 5));
            } else if (e.key === "Home") {
              e.preventDefault();
              setSliderPos(0);
            } else if (e.key === "End") {
              e.preventDefault();
              setSliderPos(100);
            } else if (e.key === "PageDown") {
              e.preventDefault();
              setSliderPos((p) => Math.max(0, p - 20));
            } else if (e.key === "PageUp") {
              e.preventDefault();
              setSliderPos((p) => Math.min(100, p + 20));
            }
          }}
          className="relative w-full aspect-[16/9] max-h-[680px] overflow-hidden cursor-ew-resize touch-pan-y bg-[#14110f] rounded-xl sm:rounded-2xl select-none outline-none shadow-xl transition-shadow duration-300 hover:shadow-2xl focus-visible:ring-2 focus-visible:ring-[#B5744C] focus-visible:ring-offset-4 focus-visible:ring-offset-[#F4F1EA]"
        >
          {/* SVG edge convolution filter for architectural wireframe drawing */}
          <svg width="0" height="0" className="absolute">
            <filter id="rwedge" colorInterpolationFilters="sRGB">
              <feColorMatrix type="saturate" values="0" />
              <feConvolveMatrix
                order="3"
                kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
                divisor="1"
                bias="0"
                preserveAlpha="true"
              />
              <feColorMatrix
                type="matrix"
                values="3 0 0 0 0  3 0 0 0 0  3 0 0 0 0  0 0 0 1 0"
              />
            </filter>
          </svg>

          {/* Finished Realistic Render (Right / Underneath) */}
          <Image fill unoptimized
            src={IMAGE_URL}
            alt="Finished render of a bedroom"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
          />

          {/* Wireframe Architectural Blueprint (Left / Overlay clipped) */}
          <div
            style={{
              clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
            }}
            className="absolute inset-0 bg-[#14110f] pointer-events-none"
          >
            <Image fill unoptimized
              src={IMAGE_URL}
              alt="Wireframe plan of the same bedroom"
              draggable={false}
              style={{
                filter: "url(#rwedge)",
              }}
              className="absolute inset-0 w-full h-full object-cover select-none"
            />
          </div>

          {/* Wireframe Tag */}
          <span className="absolute top-4 left-4 font-sans text-xs tracking-widest uppercase px-3 py-1.5 bg-[#161513]/75 text-[#F4F1EA] rounded backdrop-blur-sm pointer-events-none">
            Wireframe
          </span>

          {/* Finished room Tag */}
          <span className="absolute top-4 right-4 font-sans text-xs tracking-widest uppercase px-3 py-1.5 bg-[#161513]/75 text-[#F4F1EA] rounded backdrop-blur-sm pointer-events-none">
            Finished room
          </span>

          {/* Slider Dividing Line and Circular Drag Button */}
          <div
            style={{
              left: `${sliderPos}%`,
              transform: "translateX(-1px)",
            }}
            className="absolute top-0 bottom-0 w-[2px] bg-[#F4F1EA] pointer-events-none"
          >
            <div className="absolute top-1/2 left-1/2 w-12 h-12 -mt-6 -ml-6 rounded-full bg-[#F4F1EA] text-[#161513] flex items-center justify-center font-sans text-lg font-semibold shadow-md pointer-events-none hover:scale-110 transition-transform">
              ⇄
            </div>
          </div>
        </motion.div>

        {/* Accessible Interaction Cue */}
        <p className="font-sans text-xs text-center text-[#4A453D]/70 mt-3 select-none" aria-hidden="true">
          Drag divider horizontally · Use ← / → arrow keys to adjust when focused
        </p>
      </div>
    </section>
  );
}
