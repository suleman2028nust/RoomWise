"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export default function FinalCTA() {
  const [showToast, setShowToast] = useState(false);

  return (
    <section
      id="cta"
      className="w-full bg-[#161513] text-[#F4F1EA] px-[clamp(20px,4vw,56px)] py-[clamp(100px,18vh,180px)]"
    >
      <div className="max-w-[1240px] mx-auto flex flex-col items-start">
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="font-serif font-normal text-[clamp(44px,7.5vw,112px)] leading-[0.98] tracking-[-0.02em] text-[#F4F1EA] m-0 max-w-[1000px]"
        >
          Your dream space is closer than you think.
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 0.8, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="font-sans text-[clamp(16px,2vw,20px)] leading-[1.55] mt-8 mb-10 max-w-[540px]"
        >
          Start with the room you have. Discover what it could become.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <button
            type="button"
            onClick={() => setShowToast(true)}
            className="rwb font-sans text-base font-medium bg-[#F4F1EA] text-[#161513] px-9 py-4.5 rounded-full border-0 cursor-pointer shadow-lg hover:scale-105 active:scale-95 transition-transform"
          >
            Start Designing
          </button>

          {showToast && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              className="font-sans text-sm text-[#F4F1EA]/70 mt-4"
            >
              The studio is coming soon. This landing page is the first milestone.
            </motion.p>
          )}
        </motion.div>
      </div>
    </section>
  );
}
