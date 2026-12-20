'use client';

import { useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react';
import { PencilRuler, Undo2, X } from 'lucide-react';
import { getRoomPreset } from '@/data/roomPresets';
import { useRoomStore } from '@/store/roomStore';
import { openingEnds, parseRoomSize, recognizeOutline, wallStroke, type Point, type Outline } from '@/lib/roomSketch';
import type { RoomOpening } from '@/types/roomwise';

export type SketchInput = { submit: (phrase: string) => void };
type SketchProps = { ref: Ref<SketchInput>; close: () => void };
type Size = { width: number; length: number; roomType: string };

export default function RoomSketch({ ref, close }: SketchProps) {
  const [outline, setOutline] = useState<Outline>();
  const [room, setRoom] = useState<Size>();
  const [openings, setOpenings] = useState<RoomOpening[]>([]);
  const [mark, setMark] = useState<ReturnType<typeof wallStroke>>();
  const [stroke, setStroke] = useState<Point[]>([]);
  const [message, setMessage] = useState('');
  const [text, setText] = useState('');
  const drawing = useRef<{ id: number; points: Point[] } | null>(null);
  const store = useRoomStore();

  function submit(phrase: string) {
    if (!outline) return setMessage('Draw the room outline first.');
    if (!room) {
      const size = parseRoomSize(phrase);
      if (!size) return setMessage('Give both dimensions in feet or metres. Each side must be 3–12 m (about 10–39 ft).');
      const scale = Math.min(740/size.width, 450/size.length);
      const width = scale*size.width, height = scale*size.length;
      setOutline({x:(900-width)/2,y:(580-height)/2,width,height});
      setRoom({ ...size, roomType: size.roomType ?? store.preferences.roomType });
    } else {
      const command = phrase.toLowerCase().match(/^(?:please )?(?:add|place|put|insert) (?:a |an )?(window|door)(?: here)?[.!?]?$/);
      if (!command) return setMessage('Say “Add a window here” or “Add a door here”.');
      if (!mark) return setMessage('Draw a line along a wall first.');
      if (openings.some(existing => existing.wall === mark.wall &&
        existing.offsetFromCorner < mark.offsetFromCorner + mark.width &&
        mark.offsetFromCorner < existing.offsetFromCorner + existing.width)) {
        return setMessage('That line overlaps another opening. Mark a clear section of wall.');
      }
      const type = command[1] === 'door' ? 'door' : 'window';
      setOpenings([...openings, { ...mark, type, id:'sketch-'+openings.length }]);
      setMark(undefined);
    }
    setMessage('');
    setText('');
  }
  useImperativeHandle(ref, () => ({ submit }));

  function create() {
    if (!room || mark) return;
    store.createProject({ ...room, name: room.roomType+' sketch', openings,
      height:getRoomPreset(room.roomType).height, currency:store.preferences.currency,
      budget:store.preferences.budget, style:store.preferences.style });
    store.setActiveView('3d');
    close();
  }

  function point(event: PointerEvent<SVGSVGElement>) {
    const screen = new DOMPoint(event.clientX,event.clientY);
    return screen.matrixTransform(event.currentTarget.getScreenCTM()!.inverse());
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (drawing.current?.id !== event.pointerId) return;
    const points = [...drawing.current.points, point(event)];
    drawing.current = null;
    setStroke([]);
    if (room && outline) {
      const segment = wallStroke(points,outline,room);
      setMark(segment);
      setMessage(segment ? '' : 'Draw at least 35 cm along one wall, close to its edge.');
    } else {
      const rectangle = recognizeOutline(points);
      setOutline(rectangle);
      setMessage(rectangle ? '' : 'Trace a larger rectangle or drag between opposite corners.');
    }
  }

  function undo() {
    setMessage('');
    setText('');
    if (mark) setMark(undefined);
    else if (openings.length) setOpenings(openings.slice(0,-1));
    else if (room) setRoom(undefined);
    else setOutline(undefined);
  }

  const hint = !outline ? 'Draw a rectangle or drag between opposite corners.'
    : !room ? 'Use Voice or type “This is my bedroom, 12 by 14 feet”.'
    : mark ? 'Use Voice or type “Add a window here” or “Add a door here”.'
    : 'Draw a line along a wall for a window or door, or open your new room in 3D.';
  const example = room ? 'Add a window here' : 'Bedroom, 12 by 14 feet';
  return (
    <section aria-label="Sketch a new room" className="absolute inset-0 z-[25] flex flex-col bg-[#f4f1ea] p-4 sm:p-6 gap-3">
      <div className="flex items-center gap-3">
        <PencilRuler size={19} />
        <h2 className="font-semibold text-sm">Sketch a new room</h2>
        <button type="button" onClick={undo} disabled={!outline} className="ml-auto inline-flex gap-1 items-center text-sm disabled:opacity-40"><Undo2 size={16}/>Undo</button>
        <button type="button" onClick={close} aria-label="Cancel sketch" className="p-2"><X size={18}/></button>
      </div>
      <p aria-live="polite" className="text-center text-sm text-[#504b40]">{hint}</p>
      <div className="flex-1 min-h-0 flex items-center justify-center">
        <svg viewBox="0 0 900 580" aria-label="Room drawing area"
          className="aspect-[900/580] w-auto h-auto max-w-full max-h-full touch-none cursor-crosshair select-none rounded-xl border border-stone-300 bg-white"
          onPointerDown={event=>{
            if (drawing.current || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drawing.current = {id:event.pointerId,points:[point(event)]};
            setMessage('');
            setMark(undefined);
          }}
          onPointerMove={event=>{
            const active = drawing.current;
            if (active?.id !== event.pointerId) return;
            active.points.push(point(event));
            setStroke([...active.points]);
          }}
          onPointerUp={finish}
          onPointerCancel={()=>{ drawing.current=null; setStroke([]); }}>
          <defs><pattern id="sketch-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1.2" fill="#d6d1c5"/></pattern></defs>
          <rect width="900" height="580" fill="url(#sketch-grid)"/>
          {outline && <rect aria-label="Room outline" {...outline} fill="#eef0e7" fillOpacity=".7" stroke="#474e37" strokeWidth="6"/>}
          {outline && room && <>
            <text x={outline.x+outline.width/2} y={outline.y+outline.height/2} textAnchor="middle" fill="#464f38" fontSize="18">
              {room.width.toFixed(2)} × {room.length.toFixed(2)} m
            </text>
            {openings.map(opening => <line key={opening.id} {...openingEnds(opening,outline,room)}
              stroke={opening.type==='window'?'#43849b':'#aa653a'} strokeWidth="12"/>)}
            {mark && <line {...openingEnds(mark,outline,room)} stroke="#b5744c" strokeWidth="10" strokeDasharray="8 4"/>}
          </>}
          <polyline points={stroke.map(point=>[point.x,point.y].join(',')).join(' ')} fill="none" stroke="#b5744c" strokeWidth="5" strokeLinecap="round"/>
        </svg>
      </div>
      {message && <p role="alert" className="text-center text-sm text-red-800">{message}</p>}
      {room && <p role="status" className="text-center text-xs">
        {room.roomType} · {room.width.toFixed(2)} × {room.length.toFixed(2)} m · {openings.length} {openings.length === 1 ? 'opening' : 'openings'}
        {mark && ' · '+mark.wall+' wall, '+mark.width.toFixed(2)+' m marked'}
      </p>}
      <form className="flex flex-wrap gap-2 justify-center" onSubmit={event=>{event.preventDefault();submit(text.trim());}}>
        <input aria-label="Sketch command" placeholder={example} value={text} onChange={event=>setText(event.target.value)}
          className="rounded-full px-4 py-2 border border-stone-300 bg-white w-72 max-w-full text-sm"/>
        <button className="rounded-full px-4 py-2 text-sm bg-stone-200">Apply command</button>
        <button type="button" disabled={!room || !!mark} onClick={create} className="rounded-full bg-[#414a32] text-white px-5 py-2 text-sm disabled:opacity-40">Create in 3D</button>
      </form>
    </section>
  );
}
