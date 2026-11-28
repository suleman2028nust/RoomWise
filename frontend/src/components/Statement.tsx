"use client";

import { motion } from "framer-motion";

export default function Statement() {
  const cards = [
    {
      metric: "6",
      label: "LAYOUT RULES",
      desc: "Boundary, overlap, door, window, clearance and budget checks run on every change.",
    },
    {
      metric: "2D + 3D",
      label: "ONE SHARED ROOM",
      desc: "Move a bed on the plan and the same bed moves in 3D, with nothing out of sync.",
    },
    {
      metric: "Rs 0",
      label: "TO RUN",
      desc: "Instant Groq AI layout proposals with browser-based geometric fallback. No paywalls, no mandatory sign-in.",
    },
  ];

  return (
    <section className="w-full bg-[#F4F1EA] text-[#161513] px-[clamp(20px,4vw,56px)] py-[clamp(64px,10vh,110px)] border-t border-[#161513]/10">
      <div className="max-w-[1240px] mx-auto">
        <motion.h2
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="font-display font-medium text-[clamp(30px,4.4vw,61px)] leading-[1.04] tracking-[-0.03em] mb-[clamp(48px,7vh,80px)] max-w-[800px]"
        >
          Plan rooms you can actually walk through.
        </motion.h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12 pt-8 border-t border-[#161513]/15">
          {cards.map((card, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.7, delay: idx * 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col"
            >
              <div className="font-display font-medium text-[clamp(35px,4vw,54px)] leading-none text-[#161513] tracking-tight mb-3">
                {card.metric}
              </div>
              <div className="font-sans text-[12px] font-semibold tracking-[0.16em] uppercase text-[#596034] mb-3">
                {card.label}
              </div>
              <p className="font-sans text-[16px] leading-[1.55] text-[#4A453D] m-0">
                {card.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
