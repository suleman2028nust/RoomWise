"use client";

import { motion } from "framer-motion";

const STEPS = [
  {
    num: "01",
    title: "Measure Your Space",
    desc: "Enter length, width and height, then place doors and windows.",
  },
  {
    num: "02",
    title: "Arrange Your Furniture",
    desc: "Drag, rotate and snap pieces into place on the 2D plan.",
  },
  {
    num: "03",
    title: "Explore in 3D",
    desc: "Orbit the room and zoom in to check the furniture from different angles.",
  },
  {
    num: "04",
    title: "Improve Your Design",
    desc: "Compare the proposed layout with your original, then apply the changes you like.",
  },
];

export default function ProcessSteps() {
  return (
    <section id="how" className="w-full bg-solid text-[#F4F1EA] px-[clamp(20px,4vw,56px)] py-[clamp(80px,14vh,130px)]">
      <div className="max-w-[1240px] mx-auto">
        <motion.h2
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="font-display font-medium text-[clamp(29px,4.4vw,58px)] leading-[1.02] tracking-[-0.03em] text-[#F4F1EA] m-0 mb-16 max-w-[800px]"
        >
          From measuring tape to finished room.
        </motion.h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 md:gap-10 pt-10 border-t border-[#F4F1EA]/15">
          {STEPS.map((step, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.7, delay: idx * 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col group"
            >
              <div className="font-display font-medium text-[clamp(42px,4.8vw,54px)] leading-none text-clay mb-4 group-hover:scale-105 transition-transform duration-300 origin-left">
                {step.num}
              </div>
              <h3 className="font-display text-[clamp(18px,2vw,23px)] font-medium text-[#F4F1EA] m-0 mb-3 tracking-tight">
                {step.title}
              </h3>
              <p className="font-sans text-[15px] leading-[1.6] text-[#F4F1EA]/75 m-0">
                {step.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
