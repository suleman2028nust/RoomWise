"use client";

import { motion } from "framer-motion";

const RULES = [
  {
    num: "(01)",
    title: "Room boundary",
    desc: "Furniture that extends past a wall is flagged, with the overflow amount shown.",
  },
  {
    num: "(02)",
    title: "Furniture collision",
    desc: "Floor footprints that intersect are highlighted on both objects.",
  },
  {
    num: "(03)",
    title: "Door access",
    desc: "Anything inside the door swing or clearance zone gets a warning.",
  },
  {
    num: "(04)",
    title: "Window access",
    desc: "Blocked windows are flagged, with a nearby position suggested.",
  },
  {
    num: "(05)",
    title: "Walking clearance",
    desc: "Passages narrower than your chosen minimum are measured and called out.",
  },
  {
    num: "(06)",
    title: "Budget",
    desc: "Prices add up as you plan and show how far over you are.",
  },
];

export default function FeaturesRules() {
  return (
    <section
      id="features"
      className="w-full bg-[#F4F1EA] text-[#161513] px-[clamp(20px,4vw,56px)] py-[clamp(72px,12vh,120px)] border-t border-[#161513]/10"
    >
      <div className="max-w-[1240px] mx-auto">
        {/* Header Block */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-16 pb-8 border-b border-[#161513]/15"
        >
          <div className="max-w-[700px]">
            <div className="font-sans text-[12px] font-semibold tracking-[0.16em] uppercase text-[#596034] mb-3">
              WHAT THE ASSISTANT CHECKS
            </div>
            <h2 className="font-display font-medium text-[clamp(29px,4.4vw,58px)] leading-[1.02] tracking-[-0.03em] text-[#161513] m-0">
              Six rules. Every one explained.
            </h2>
          </div>
          <p className="font-sans text-[16px] leading-[1.55] text-[#4A453D] max-w-[420px] m-0">
            Each issue names the rule, the objects involved and the reason. Suggestions are optional, so you stay in control.
          </p>
        </motion.div>

        {/* 6 Rules List */}
        <div className="divide-y divide-[#161513]/15">
          {RULES.map((rule, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="py-7 md:py-8 flex flex-col md:flex-row md:items-baseline justify-between gap-4 group hover:bg-[#161513]/[0.02] transition-colors px-2 md:px-4"
            >
              <div className="flex items-baseline gap-6 md:w-[380px] shrink-0">
                <span className="font-sans text-xs tracking-wider text-[#596034] font-medium w-8">
                  {rule.num}
                </span>
                <h3 className="font-display text-[clamp(21px,2.5vw,29px)] font-medium text-[#161513] m-0 tracking-tight group-hover:text-[#596034] transition-colors">
                  {rule.title}
                </h3>
              </div>
              <p className="font-sans text-[16px] leading-[1.55] text-[#4A453D] max-w-[540px] m-0">
                {rule.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
