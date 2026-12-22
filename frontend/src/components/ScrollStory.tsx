"use client";

import { memo, useRef, useState, useSyncExternalStore } from "react";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRoomStore } from "@/store/roomStore";
import { PlanFloor, PlanFurniture, PlanMeasure, PlanOpening } from "./studio/PlanDrawing";
import { FURNITURE_CATALOG } from "@/data/furnitureCatalog";

const motionPreference = "(prefers-reduced-motion: reduce)";
function watchMotionPreference(update: () => void) {
  const query = window.matchMedia(motionPreference);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

const scenes = [
  { name: "Room", title: "Start with the room.", text: "This living room measures 4.8 × 4 metres. A tall window on the left sets the limit for shelving.", at: 0 },
  { name: "Layout", title: "Give everyone a seat.", text: "A three-seat sofa anchors the room. A lounge chair faces it across a round table, with a pouf for an extra guest.", at: .38 },
  { name: "Floor plan", title: "Check the way in.", text: "The door swings into the front corner. Moving the pouf onto the rug leaves the entrance clear.", at: .575 },
  { name: "Finishes", title: "Try a different fabric.", text: "Compare three sofa colours against the same oak floor and woven rug.", at: .74 },
  { name: "Details", title: "Bring the room to life.", text: "A reading lamp lights the sofa, a fiddle-leaf fig fills the window corner, and a pair of prints ties the colours together.", at: .97 },
];
const fabrics = [
  {name:"Olive", color:"#72816a", image:"olive"},
  {name:"Linen", color:"#e9dfce", image:"linen"},
  {name:"Clay", color:"#bf7458", image:"clay"},
] as const;

const placement: [string, number, number, number][] = [
  ["rug-living-01", 2.46, 2.04, Math.PI/2],
  ["sofa-3seat-01", 2.35, .63, 0],
  ["round-coffee-table-01", 2.4, 2.03, 0],
  ["spindle-lounge-chair", 3.89, 2.51, 2.03],
  ["round-pouf", 1.4, 2.68, 0],
];

const StoryPlan = memo(function StoryPlan({progress, reduced, fabric}: {progress: MotionValue<number>; reduced: boolean; fabric: number}) {
  const xShift = useTransform(progress,[.49,.56],[-90,0]);
  const yShift = useTransform(progress,[.49,.56],[89,0]);
  const warning = useTransform(progress,[.50,.55],[.45,0]);
  return <svg viewBox="0 0 720 600" className="absolute inset-0 w-full h-full" aria-hidden>
    <PlanFloor origin={[72,60]} width={576} depth={480} scale={120} color="#d7bc9b"/>
    <PlanOpening op={{id:'window',type:'window',wall:'west',offsetFromCorner:1,width:2.16}} start={[72,180]} end={[72,439]} selected={false}/>
    <PlanOpening op={{id:'door',type:'door',wall:'north',offsetFromCorner:.12,width:.9}} start={[86.4,540]} end={[194.4,540]} selected={false}/>
    <PlanMeasure start={[72,30]} distance={576} label="4.8 m"/>
    <PlanMeasure start={[42,540]} distance={480} label="4 m" vertical/>
    {!reduced && <motion.path d="M86.4 540v-108a108 108 0 0 1 108 108Z" fill="#c85d3b" style={{opacity:warning}}/>}
    {placement.map(([id,x,z,rotationY]) => {
      const item = FURNITURE_CATALOG.find(f=>f.id===id)!;
      const moving = id==="round-pouf" && !reduced;
      return <motion.g key={id} style={moving ? {x:xShift,y:yShift} : undefined}>
        <PlanFurniture item={{...item, catalogItemId:id, position:{x,z}, rotationY,
          color:id==='sofa-3seat-01' ? fabrics[fabric].color : item.defaultColor, isResizable:false}}
          center={[72+x*120,60+z*120]} scale={120}/>
      </motion.g>;
    })}
  </svg>;
});

// Coordinates on the original 1920 × 1600 projection. Each texture only
// contains its own visible pixels and contact shadow.
const bounds = {
  shell: [170, 128, 1586, 1376],
  art: [1043, 447, 337, 249],
  rug: [420, 797, 1092, 568],
  plant: [733, 377, 191, 471],
  lamp: [1402, 753, 178, 361],
  table: [815, 906, 282, 257],
  chair: [1030, 1059, 278, 264],
  stool: [564, 942, 207, 189],
  linen: [862, 647, 586, 437],
  olive: [862, 647, 586, 437],
  clay: [862, 647, 586, 437],
} as const;

function layerStyle(image: keyof typeof bounds) {
  const [left, top, width, height] = bounds[image];
  return {
    left: left / 1920 * 100 + '%',
    top: top / 1600 * 100 + '%',
    width: width / 1920 * 100 + '%',
    height: height / 1600 * 100 + '%',
  };
}

type LayerProps = {
  image: keyof typeof bounds;
  start: number;
  progress: MotionValue<number>;
  reduced: boolean;
  travel: number;
  duration?: number;
  fabric?: number;
};

const Piece = memo(function Piece({image, start, progress, reduced, travel, duration=.10, fabric}: LayerProps) {
  // The chair follows the front edge so its legs stay on the floor.
  // Convert projection units into percentages of each cropped layer.
  const [, , width, height] = bounds[image];
  const x = travel / width * 100;
  const y = Math.abs(travel) * (image === "chair" ? -.58 : .45) / height * 100;
  const range = [start, start + duration];
  const opacity = useTransform(progress, [start, start + duration * .12], [0, 1]);
  const transform = useTransform(progress, range, [
    `translate3d(${x}%,${y}%,0)`,
    'translate3d(0%,0%,0)',
  ], {ease: t => t * t * (3 - 2 * t)});
  return <motion.div className="absolute" style={{
    ...layerStyle(image), opacity: reduced ? 1 : opacity, transform: reduced ? 'none' : transform,
  }}>
    {fabric === undefined
      ? <motion.img src={'/story/'+image+'.webp'} alt="" draggable={false} className="block size-full"/>
      : fabrics.map((f,i) => <motion.img key={f.image} src={'/story/'+f.image+'.webp'} alt="" draggable={false}
          className="absolute inset-0 size-full" initial={false} animate={{opacity:i===fabric ? 1 : 0}}
          transition={{duration:reduced ? 0 : .25}}/>)}
  </motion.div>;
});

export default function ScrollStory() {
  const container = useRef<HTMLElement>(null);
  const [step,setStep] = useState(0);
  const [chosenFabric,setFabric] = useState<number | null>(null);
  const [sample,setSample] = useState(0);
  const fabric = chosenFabric ?? sample;
  const openStudio = useRoomStore(s=>s.openStudio);
  const reduceMotion = useSyncExternalStore(watchMotionPreference,
    () => window.matchMedia(motionPreference).matches, () => false);
  const reduced = useRoomStore(s=>s.settings.reducedMotion) || reduceMotion;
  const {scrollYProgress} = useScroll({target:container,offset:["start start","end end"]});
  // Smooth discrete mouse-wheel ticks with one shared, non-bouncing spring.
  const slideProgress = useSpring(scrollYProgress, {stiffness: 220, damping: 30, restDelta: .0001, restSpeed: .001});
  useMotionValueEvent(scrollYProgress,"change",value=>{
    if (reduced) return;
    const swatch = value < .7 ? 0 : value < .76 ? 1 : value < .84 ? 2 : 0;
    if (swatch !== sample) setSample(swatch);
    const next = value < .125 ? 0 : value < .45 ? 1 : value < .63 ? 2 : value < .82 ? 3 : 4;
    if (next !== step) setStep(next);
  });
  const planOpacity = useTransform(scrollYProgress,[.395,.47,.58,.65],[0,1,1,0]);
  const roomOpacity = useTransform(planOpacity,v=>1-v);
  const stage = scenes[step];
  const common = {progress:slideProgress,reduced};

  function jump(index:number) {
    const el = container.current;
    if (!el) return;
    if (reduced) { setStep(index); return; }
    window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top+scenes[index].at*(el.offsetHeight-window.innerHeight),behavior:"smooth"});
  }

  return <section id="story" ref={container} className={reduced ? "relative" : "relative h-[430svh]"}>
    <div className="sticky top-0 min-h-svh [contain:paint] bg-canvas overflow-hidden flex items-center">
      <div className="mx-auto w-full max-w-[1640px] grid items-center px-[5vw] pt-20 pb-6 md:grid-cols-[38%_62%]">
        <div className="relative z-10 order-2 md:order-1">
          <nav aria-label="Story scenes" className="flex items-center gap-3 lg:gap-5 mb-5 md:mb-8">
            {scenes.map((scene,i)=><button key={scene.name} type="button" aria-current={step===i ? "step" : undefined}
              onClick={()=>jump(i)} className={`text-[12px] lg:text-[14px] whitespace-nowrap font-medium border-b py-2 cursor-pointer transition-colors ${step===i ? "text-ink border-clay" : "text-muted border-transparent hover:text-ink"}`}>
              {scene.name}
            </button>)}
          </nav>
          <motion.div key={stage.name} initial={reduced ? false : {opacity:0,y:14}} animate={{opacity:1,y:0}} transition={{duration:.34}}>
            <h2 className="font-display font-medium text-[clamp(34px,4.65vw,78px)] leading-[1.01] tracking-[-.04em] text-ink max-w-[14ch]">{stage.title}</h2>
            <p className="max-w-[39ch] mt-4 md:mt-6 text-muted text-[clamp(15px,1.3vw,20px)] leading-relaxed">{stage.text}</p>
          </motion.div>
          <div className="mt-5 md:mt-8 h-12 flex items-center">
            {step===3 ? <div className="flex gap-4" role="group" aria-label="Sofa upholstery">
              {fabrics.map((f,i)=><button type="button" key={f.name} aria-pressed={fabric===i} onClick={()=>setFabric(i)}
                className="flex flex-col items-center gap-2 text-xs text-ink cursor-pointer">
                <span className={`size-8 rounded-full ring-offset-2 ring-offset-canvas ${fabric===i ? "ring-1 ring-ink" : ""}`} style={{backgroundColor:f.color}}/>{f.name}
              </button>)}
            </div> : <button type="button" onClick={()=>step===4 ? openStudio() : jump(step+1)}
              className="group inline-flex items-center gap-3 font-medium text-ink cursor-pointer">
              {["Furnish the room","View floor plan","Compare fabrics","","Start designing"][step]}
              <ArrowRight size={20} className="motion-safe:transition-transform group-hover:translate-x-1"/>
            </button>}
          </div>
        </div>
        <div className="order-1 md:order-2 w-full max-w-[min(100%,47svh)] md:max-w-[min(100%,95svh)] aspect-[6/5] mx-auto relative pointer-events-none select-none"
          role="img" aria-label={step===2 ? "Floor plan showing door clearance and seating" : "Living room with oak flooring and a tall window, furnished in stages"}>
          <motion.div className="absolute inset-0" style={{opacity:reduced ? +(step!==2) : roomOpacity}}>
            <motion.img src="/story/shell.webp" alt="" style={layerStyle("shell")} className="absolute"/>
            {(!reduced || step===4) && <Piece {...common} image="art" start={.89} travel={235} duration={.075}/>}
            {(!reduced || step>0) && <>
              <Piece {...common} image="rug" start={.02} travel={-460}/>
              {(!reduced || step===4) && <>
                <Piece {...common} image="plant" start={.79} travel={-550}/>
                <Piece {...common} image="lamp" start={.84} travel={185} duration={.085}/>
              </>}
              <Piece {...common} image="olive" fabric={fabric} start={.09} travel={-690} duration={.115}/>
              <Piece {...common} image="table" start={.17} travel={655}/>
              <Piece {...common} image="chair" start={.235} travel={385}/>
              <Piece {...common} image="stool" start={.29} travel={-430} duration={.085}/>
            </>}
          </motion.div>
          <motion.div className="absolute inset-0" style={{opacity:reduced ? +(step===2) : planOpacity}}>
            <StoryPlan progress={scrollYProgress} reduced={reduced} fabric={fabric}/>
          </motion.div>
        </div>
      </div>
    </div>
  </section>;
}
