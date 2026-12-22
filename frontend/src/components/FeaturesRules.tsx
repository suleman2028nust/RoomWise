"use client";

import { useState } from "react";
import { ArrowRight, Blend, Check, DoorOpen, Footprints, Frame, PanelsTopLeft, RotateCcw, Wallet, TriangleAlert } from "lucide-react";
import { FURNITURE_CATALOG } from "@/data/furnitureCatalog";
import { useRoomStore } from "@/store/roomStore";
import { PlanFurniture, PlanOpening } from "./studio/PlanDrawing";

const limit = 250000;
const money = (value: number) => value.toLocaleString("en-US");
const price = (id: string) => FURNITURE_CATALOG.find(item => item.id === id)?.price ?? 0;
const essentials = ["sofa-3seat-01", "rug-living-01", "round-coffee-table-01", "round-pouf"]
  .reduce((sum, id) => sum + price(id), 0);
const furnished = essentials + price("spindle-lounge-chair");
const balance = (total: number) =>
  `PKR ${money(Math.abs(total - limit))} ${total > limit ? "over" : "left"}`;

const checks = [
  { title: "Room boundary", icon: Frame, detail: "The sofa extends 30 cm past the wall. Slide it left to bring the whole frame inside.", issue: "30 cm outside the room", action: "Slide sofa", result: "Sofa fits inside the walls" },
  { title: "Furniture collision", icon: Blend, detail: "The chair overlaps the coffee table. Both can sit on the rug, but they need separate floor space.", issue: "Chair overlaps table", action: "Move chair", result: "Chair and table clear" },
  { title: "Door access", icon: DoorOpen, detail: "The door catches the pouf halfway through its swing. Move the pouf to the edge of the rug.", issue: "Door swing blocked", action: "Move pouf", result: "Door opens fully" },
  { title: "Window access", icon: PanelsTopLeft, detail: "A tall bookcase covers the window. Slide it along the wall to let daylight back in.", issue: "Window obstructed", action: "Slide bookcase", result: "Window unobstructed" },
  { title: "Walking clearance", icon: Footprints, detail: "Trace the route from the door to the sofa. Shift the pouf to make space for a direct path.", issue: "Path to sofa blocked", action: "Clear path", result: "Route to sofa clear" },
  { title: "Budget", icon: Wallet, detail: "The five pieces cost more than the PKR 250,000 limit. Keep the pouf for extra seating and skip the chair.", issue: balance(furnished), action: "Remove chair", result: balance(essentials) },
];

function FitPlan({ index, fixed }: { index: number; fixed: boolean }) {
  const reduced = useRoomStore(s => s.settings.reducedMotion);
  const total = fixed ? essentials : furnished;
  const problem = fixed ? -1 : index;
  const accent = fixed ? "#186749" : "#b23b1c";
  const zones = [
    "M480 17h30v90h-30Z",
    "M268 183h46v64h-46Z",
    "M12 400v-90a90 90 0 0 1 90 90Z",
    "M-10 125h50v90h-50Z",
    "M32 400v-96Q32 196 120 119l45 36Q82 232 82 304v96Z",
    "M339 201h100v100H339Z",
  ];
  function piece(id: string, x: number, y: number, angle = 0, hidden = false) {
    const entry = FURNITURE_CATALOG.find(item => item.id === id)!;
    return <g key={id} className={reduced ? "" : "motion-safe:transition-[transform,opacity] motion-safe:duration-700 motion-safe:ease-in-out"}
      style={{transform: `translate(${x}px, ${y}px)`, opacity: hidden ? 0 : 1}}>
      <PlanFurniture center={[0,0]} scale={100} item={{...entry, catalogItemId:id, position:{x:x/100,z:y/100},
        rotationY:angle, color:id==="sofa-3seat-01" ? "#748267" : entry.defaultColor, isResizable:false}}/>
    </g>;
  }
  return <svg viewBox="-70 -47 620 480" className="w-full h-full" aria-hidden>
    <defs>
      <pattern id="fit-planks" width="125" height="40" patternUnits="userSpaceOnUse">
        <path d="M0 0H125M0 20H125M24 0V20M88 20V40" fill="none" stroke="#d9ccb6" strokeWidth=".8"/>
      </pattern>
      <pattern id="fit-warning" width="8" height="8" patternUnits="userSpaceOnUse">
        <path d="M0 8L8 0" stroke="#cd512d" strokeWidth="2"/>
      </pattern>
    </defs>
    <path d="M0 -25H480M0 -31v12M480 -31v12M-31 0V400M-37 0h12M-37 400h12" stroke="#c4cebc" opacity=".7"/>
    <g fill="#f7f2e6" textAnchor="middle" fontSize="15">
      <text x="240" y="-31">4.8 m</text><text transform="translate(-39 200) rotate(-90)">4 m</text>
    </g>
    <rect width="480" height="400" fill="#f3e8d6" stroke="#a6ac98" strokeWidth="16"/>
    <rect width="480" height="400" fill="url(#fit-planks)"/>
    <PlanOpening op={{id:"window",type:"window",wall:"west",offsetFromCorner:1,width:2.16}} start={[0,100]} end={[0,316]} selected={false}/>
    <PlanOpening op={{id:"door",type:"door",wall:"north",offsetFromCorner:.12,width:.9}} start={[12,400]} end={[102,400]} selected={false}/>
    {piece("rug-living-01",246,204,Math.PI/2)}
    {piece("sofa-3seat-01",problem===0 ? 400 : 235,62)}
    {piece("round-coffee-table-01",240,203)}
    {piece("spindle-lounge-chair",problem===1 ? 289 : 389,problem===1 ? 215 : 251,2.03,index===5 && fixed)}
    {piece("round-pouf",problem===2 || problem===4 ? 61 : 140,problem===2 ? 356 : problem===4 ? 263 : 268)}
    {index===3 && piece("bookshelf-tall-01",22,fixed ? 49 : 170,Math.PI/2)}
    {index!==5 && <path d={zones[index]} fill={accent} fillOpacity=".18" stroke={accent} strokeWidth="2.5" strokeDasharray="6 4"/>}
    {!fixed && <path d={zones[index]} fill="url(#fit-warning)" stroke={accent} strokeWidth="2"/>}
    {index===5 && <g transform="translate(50 320)">
      <rect width="380" height="65" rx="8" fill="#fffdf7"/>
      <text x="190" y="31" fontSize="24" fontWeight="600" textAnchor="middle" fill={accent}>PKR {money(total)} / {money(limit)}</text>
      <path d="M15 49h350" stroke="#dfdacf" strokeWidth="6"/>
      <path d={`M15 49h${Math.min(350, 310 * total / limit)}`} stroke={accent} strokeWidth="6"/>
      <path d="M325 41v16" stroke="#292b25" strokeWidth="2"/>
    </g>}
  </svg>;
}

export default function FeaturesRules() {
  const [index, setIndex] = useState(0);
  const [fixed, setFixed] = useState(false);
  const current = checks[index];
  function select(i: number) {
    setIndex(i);
    setFixed(false);
  }
  return <section id="features" className="scroll-mt-16 border-t border-ink/10 px-[5vw] py-16 lg:py-16">
    <div className="max-w-[1240px] mx-auto">
      <p className="text-olive text-xs uppercase tracking-[.16em] font-semibold mb-3">Interactive layout checks</p>
      <h2 className="font-display font-medium text-[clamp(32px,4.4vw,58px)] leading-[1.04] tracking-[-.04em] mb-7 lg:mb-9">What fits in your room?</h2>
      <div className="grid md:grid-cols-[38%_1fr] gap-5 md:gap-[6%] items-center">
        <div>
          <div className="hidden md:block border-t border-ink/15">
            {checks.map(({title,icon:Icon,detail},i) => <div key={title} className="border-b border-ink/15">
              <button type="button" aria-pressed={index===i} onClick={()=>select(i)}
                className={`flex items-center gap-4 w-full cursor-pointer py-4 lg:py-5 font-display font-medium tracking-tight text-[clamp(19px,1.85vw,26px)] hover:text-olive ${index===i ? "text-olive" : "text-ink"}`}>
                <Icon size={22} strokeWidth={1.6}/>{title}
                {index===i && <ArrowRight className="ml-auto" size={20}/>}
              </button>
              {index===i && <p className="pl-[38px] text-muted leading-relaxed pb-5 -mt-1">{detail}</p>}
            </div>)}
          </div>
          <div className="md:hidden">
            <select aria-label="Layout check" className="w-full bg-inset text-ink text-lg font-medium rounded-xl p-3 border border-ink/20"
              value={index} onChange={e=>select(Number(e.target.value))}>
              {checks.map(({title},i)=><option value={i} key={title}>0{i+1} / {title}</option>)}
            </select>
            <p className="text-muted mt-3 text-[15px]">{current.detail}</p>
          </div>
        </div>
        <div className="rounded-3xl overflow-hidden bg-[#213b34] text-[#faf6eb]">
          <div className="flex items-center justify-between px-6 pt-5 text-xs uppercase tracking-[.15em] text-[#d6decf]">
            <span>Living room study</span><span>0{index+1} / 06</span>
          </div>
          <div className="my-3 px-2 h-[clamp(245px,65vw,440px)] md:h-[clamp(320px,min(35vw,51vh),440px)]" style={{backgroundImage:"radial-gradient(#ffffff20 1px, transparent 1px)", backgroundSize:"16px 16px"}}>
            <FitPlan index={index} fixed={fixed}/>
          </div>
          <div className="bg-black/20 flex items-center justify-between flex-wrap gap-3 p-4 lg:px-6">
            <span role="status" className="flex items-center gap-2 text-sm lg:text-base">
              {fixed ? <Check size={19} color="#bbdfa8"/> : <TriangleAlert size={18} color="#ffb58d"/>}
              {fixed ? current.result : current.issue}
            </span>
            <button type="button" onClick={()=>setFixed(!fixed)} className="cursor-pointer flex justify-center gap-2 items-center rounded-full bg-[#f5f1e8] hover:bg-white text-[#213b34] text-sm font-semibold px-5 py-3 max-lg:w-full lg:min-w-40">
              {fixed ? <>Undo <RotateCcw size={16}/></> : <>{current.action} <ArrowRight size={16}/></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>;
}
