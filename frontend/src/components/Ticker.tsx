"use client";

export default function Ticker() {
  const items = [
    "Room boundary",
    "Furniture collision",
    "Door access",
    "Window access",
    "Walking clearance",
    "Budget",
  ];

  return (
    <div className="w-full bg-[#161513] text-[#F4F1EA] py-4.5 border-t border-b border-[#F4F1EA]/10 overflow-hidden select-none">
      <div className="flex whitespace-nowrap animate-marquee items-center gap-8 text-[13px] tracking-[0.16em] uppercase font-sans opacity-90">
        {[...Array(4)].map((_, groupIdx) => (
          <div key={groupIdx} className="flex items-center gap-8 shrink-0">
            {items.map((item, idx) => (
              <span key={idx} className="flex items-center gap-8">
                <span>{item}</span>
                <span className="text-[#B5744C] opacity-70">·</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
