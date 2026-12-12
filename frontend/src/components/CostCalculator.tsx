"use client";

import { useState } from "react";
import { motion } from "framer-motion";

const ROOM_RATES: Record<string, number> = {
  Bedroom: 2400,
  "Living room": 3200,
  Study: 2000,
  "Kids room": 2100,
};

const FINISH_MULTIPLIERS: Record<string, number> = {
  Essential: 0.7,
  Considered: 1.0,
  Premium: 1.7,
};

const formatCurrency = (val: number) =>
  "Rs " + (Math.round(val / 1000) * 1000).toLocaleString("en-PK");

export default function CostCalculator() {
  const [roomType, setRoomType] = useState<string>("Bedroom");
  const [sqFt, setSqFt] = useState<number>(150);
  const [finish, setFinish] = useState<string>("Considered");

  const baseCost = sqFt * ROOM_RATES[roomType] * FINISH_MULTIPLIERS[finish];
  const lowEst = formatCurrency(baseCost * 0.85);
  const highEst = formatCurrency(baseCost * 1.2);
  const evenings = Math.max(1, Math.round(sqFt / 120));

  return (
    <section className="w-full bg-[#EAE5DA] text-[#161513] px-[clamp(20px,4vw,56px)] py-[clamp(72px,12vh,120px)] border-t border-[#161513]/10">
      <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        {/* Left Explanation Column */}
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <div className="font-sans text-[12px] font-semibold tracking-[0.16em] uppercase text-[#596034] mb-3">
            BUDGET-AWARE DESIGN
          </div>
          <h2 className="font-display font-medium text-[clamp(29px,4.2vw,54px)] leading-[1.02] tracking-[-0.03em] text-[#161513] m-0 mb-6">
            What will it cost?
          </h2>
          <p className="font-sans text-[16px] leading-[1.6] text-[#4A453D] max-w-[420px]">
            A quick reality check based on room type, area and finish quality. Built directly into the studio so you don&apos;t overspend before you begin.
          </p>
        </motion.div>

        {/* Right Interactive Calculator Card */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 bg-[#F4F1EA] p-6 sm:p-9 rounded-2xl border border-[#161513]/10 shadow-sm"
        >
          {/* Room Type Selector */}
          <div className="font-sans text-[12px] font-semibold tracking-[0.14em] uppercase text-[#596034] mb-3">
            Room type
          </div>
          <div className="flex flex-wrap gap-2.5 mb-6" role="radiogroup" aria-label="Select room type">
            {Object.keys(ROOM_RATES).map((type) => {
              const active = roomType === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRoomType(type)}
                  style={{
                    backgroundColor: active ? "#161513" : "transparent",
                    color: active ? "#F4F1EA" : "#161513",
                  }}
                  className="font-sans text-sm font-medium px-4 py-2.5 min-h-[44px] rounded-full border border-[#161513] transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2"
                >
                  {type}
                </button>
              );
            })}
          </div>

          {/* Size Range Slider */}
          <div className="flex justify-between items-baseline font-sans text-[12px] font-semibold tracking-[0.14em] uppercase text-[#596034] mb-3">
            <span>Size: {sqFt} sq ft</span>
          </div>
          <input
            type="range"
            min={60}
            max={500}
            step={10}
            value={sqFt}
            onChange={(e) => setSqFt(+e.target.value)}
            aria-label="Room size in square feet"
            className="w-full accent-[#161513] cursor-pointer h-2 bg-[#161513]/15 rounded-lg mb-2 focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2"
          />
          <div className="flex justify-between text-xs text-[#4A453D]/70 mb-8 select-none" aria-hidden="true">
            <span>60 sq ft (Compact)</span>
            <span>500 sq ft (Spacious)</span>
          </div>

          {/* Finish Level Selector */}
          <div className="font-sans text-[12px] font-semibold tracking-[0.14em] uppercase text-[#596034] mb-3">
            Finish level
          </div>
          <div className="flex flex-wrap gap-2.5 mb-8" role="radiogroup" aria-label="Select finish level">
            {Object.keys(FINISH_MULTIPLIERS).map((lvl) => {
              const active = finish === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setFinish(lvl)}
                  style={{
                    backgroundColor: active ? "#161513" : "transparent",
                    color: active ? "#F4F1EA" : "#161513",
                  }}
                  className="font-sans text-sm font-medium px-4 py-2.5 min-h-[44px] rounded-full border border-[#161513] transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#161513] focus-visible:ring-offset-2"
                >
                  {lvl}
                </button>
              );
            })}
          </div>

          {/* Results Summary Box */}
          <div className="border-t border-[#161513]/15 pt-6 space-y-4 font-sans text-[15px] text-[#4A453D]" aria-live="polite" aria-atomic="true">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-3 border-b border-[#161513]/10">
              <span className="font-medium text-[#161513]">Furniture and décor budget</span>
              <span className="font-display font-medium text-[22px] sm:text-[26px] text-[#161513] leading-none transition-all tracking-tight">
                {lowEst} to {highEst}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-3 border-b border-[#161513]/10">
              <span>Layout checks applied</span>
              <span className="font-medium text-[#161513]">
                Boundary, overlap, door, window, clearance
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <span>Planning time in RoomWise</span>
              <span className="font-medium text-[#161513]">
                About {evenings} evening{sqFt > 180 ? "s" : ""}
              </span>
            </div>
          </div>

          {/* Disclaimer Footnote */}
          <p className="font-sans text-xs text-[#4A453D]/80 mt-6 m-0 leading-relaxed">
            An illustrative estimate. In RoomWise you enter your own item prices and set your own budget.
          </p>
        </motion.div>
      </div>
    </section>
  );
}
