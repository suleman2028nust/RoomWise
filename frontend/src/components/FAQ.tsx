"use client";

import { useState } from "react";
import { motion } from "framer-motion";

const FAQS = [
  {
    q: "Is RoomWise really free?",
    a: "Yes. You can generate a layout with the built-in planner for free.",
  },
  {
    q: "Do I need an account?",
    a: "Sign in to open your projects. RoomWise saves them in this browser. Export a backup to move them to another device.",
  },
  {
    q: "Are the suggestions building-code advice?",
    a: "The checks are for planning. Confirm measurements and local requirements before making permanent changes.",
  },
  {
    q: "Can I keep my existing furniture?",
    a: "Yes. Add what you own first, then see what the room still needs.",
  },
  {
    q: "Will it change my layout without asking?",
    a: "Never. Suggestions are optional, and you can undo or edit every placement.",
  },
];

export default function FAQ() {
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const toggle = (idx: number) => {
    setOpenIdx(openIdx === idx ? null : idx);
  };

  return (
    <section
      id="faq"
      className="w-full bg-canvas text-ink px-[clamp(20px,4vw,56px)] py-[clamp(72px,12vh,120px)] border-t border-ink/10"
    >
      <div className="max-w-[1240px] mx-auto">
        {/* Header Block */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="mb-14"
        >
          <div className="font-sans text-[12px] font-semibold tracking-[0.16em] uppercase text-olive mb-3">
            QUESTIONS WE GET ASKED
          </div>
          <h2 className="font-display font-medium text-[clamp(29px,4.4vw,58px)] leading-[1.02] tracking-[-0.03em] text-ink m-0">
            Good to know.
          </h2>
        </motion.div>

        {/* Q&A Items */}
        <div className="divide-y divide-ink/15 border-t border-b border-ink/15">
          {FAQS.map((faq, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="py-7 md:py-9 flex flex-col md:flex-row md:items-start justify-between gap-4 md:gap-12"
            >
              <div className="md:w-1/2">
                <button
                  type="button"
                  id={`faq-btn-${idx}`}
                  aria-expanded={openIdx === idx}
                  aria-controls={`faq-answer-${idx}`}
                  onClick={() => toggle(idx)}
                  className="w-full text-left font-display text-[clamp(19px,2.4vw,27px)] font-medium text-ink tracking-tight leading-[1.15] m-0 cursor-pointer flex items-center justify-between group focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-4 rounded-lg p-1 -m-1"
                >
                  <span className="group-hover:opacity-80 transition-opacity">
                    {faq.q}
                  </span>
                  <span className="md:hidden text-xl text-olive" aria-hidden="true">
                    {openIdx === idx ? "−" : "+"}
                  </span>
                </button>
              </div>

              <div
                id={`faq-answer-${idx}`}
                role="region"
                aria-labelledby={`faq-btn-${idx}`}
                className={`md:w-1/2 ${openIdx === idx ? "block" : "hidden md:block"}`}
              >
                <p className="font-sans text-[16px] leading-[1.6] text-muted m-0">
                  {faq.a}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
