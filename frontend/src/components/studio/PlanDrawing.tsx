import type { FurnitureInstance, RoomOpening } from '@/types/roomwise';

type Point = [number, number];
const ink = '#494841';
const paper = '#fffdf7';

export function PlanFloor({origin: [x,y], width, depth, scale, material, color}: {
  origin: Point; width: number; depth: number; scale: number; material?: string; color: string;
}) {
  const tile = ['tile','marble','terrazzo'].includes(material ?? '');
  const pitch = Math.max(6, scale * (tile ? .6 : .19));
  const span = tile ? pitch : pitch * 7;
  return <g pointerEvents="none">
    <defs>
      <pattern id="plan-floor" width={span} height={pitch*3} patternUnits="userSpaceOnUse">
        {[0,1,2].map(i => <path key={i} d={`M0 ${i*pitch}h${span} M${tile ? 0 : span*(i+.5)/3} ${i*pitch}v${pitch}`}
          fill="none" stroke="#86765f" strokeOpacity=".25" strokeWidth=".85"/>)}
      </pattern>
      <pattern id="plan-weave" width="5" height="5" patternUnits="userSpaceOnUse">
        <path d="M0 5L5 0 M0 0L5 5" stroke="#796e5f" opacity=".12" strokeWidth=".5"/>
      </pattern>
      <filter id="plan-shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="1" dy="1.6" stdDeviation="1.3" floodColor="#403324" floodOpacity=".23"/>
      </filter>
    </defs>
    <rect x={x-5} y={y-5} width={width+10} height={depth+10} stroke="#373a36" strokeWidth="10" fill="#faf7f1"/>
    <rect x={x} y={y} width={width} height={depth} fill={color} opacity=".26"/>
    <rect x={x} y={y} width={width} height={depth} fill="url(#plan-floor)"/>
  </g>;
}

export function PlanOpening({op, start, end, selected}: {
  op: RoomOpening; start: Point; end: Point; selected: boolean;
}) {
  const w = Math.hypot(end[0]-start[0], end[1]-start[1]);
  const transform = {south:'',north:'scale(1 -1)',west:'matrix(0 1 1 0 0 0)',east:'rotate(90)'}[op.wall];
  return <g transform={`translate(${start.join(' ')}) ${transform}`} stroke={selected ? '#b55427' : ink} strokeWidth={selected ? 2 : 1.2}>
    <rect y="-10.5" width={w} height="11" fill={paper} stroke="none"/>
    {op.type === 'window' ? <>
      <rect y="-9" width={w} height="8" fill="#dae9ea"/>
      <path d={`M0 -5H${w} M${w/2} -9v8`}/>
    </> : op.type === 'door' ? <g pointerEvents="none">
      <path d={`M${w} 0 A${w} ${w} 0 0 1 0 ${w}`} strokeDasharray="4 2" fill="none"/>
      <rect width="3" height={w} fill={paper}/>
    </g> : <path d={`M0 -5H${w}`} strokeDasharray="3 3"/>}
    <rect y="-15" width={w} height="23" stroke="none" fill="transparent"/>
  </g>;
}

export function PlanMeasure({start, distance, label, vertical=false}: {
  start: Point; distance: number; label: string; vertical?: boolean;
}) {
  return <g transform={`translate(${start.join(' ')}) rotate(${vertical ? -90 : 0})`} pointerEvents="none" className="text-ink">
    <path d={`M0 0H${distance} M0 -6V14 M${distance} -6V14 M-4 4l8 -8 M${distance-4} 4l8 -8`}
      fill="none" stroke="currentColor" opacity=".6" strokeWidth="1"/>
    <text x={distance/2} y="-6" textAnchor="middle" fontSize="12" fontWeight="500" fill="currentColor">{label}</text>
  </g>;
}

// Local coordinates follow the catalog footprint. Keep fine strokes legible at every zoom.
export function PlanFurniture({item, center, scale}: {item: FurnitureInstance; center: Point; scale: number}) {
  const {catalogItemId:id, category} = item;
  const w = item.dimensions.width * scale, h = item.dimensions.depth * scale;
  const color = item.color ?? (category === 'bed' ? '#98a89c' : '#bea78e');
  const finish = `color-mix(in srgb, ${color} 35%, ${paper})`;
  const rug = id.includes('rug');
  const box = (x=0,y=0,width=100,height=100,r=2,fill=finish) =>
    <rect x={x} y={y} width={width} height={height} rx={r} fill={fill}/>;
  const disc = (x:number,y:number,r:number,fill=paper) => <circle cx={x} cy={y} r={r} fill={fill}/>;
  function symbol() {
    if (rug) return <g stroke="#938574">
      {box(0,0,100,100,0,finish)}{box(0,0,100,100,0,'url(#plan-weave)')}
      {box(2,2,96,96,0,'none')}{box(4,4,92,92,0,'none')}
    </g>;
    if (category === 'bed') {
      const single = item.dimensions.width < 1.35;
      return <>
        {box(0,0,100,100,2,'#b9a48a')}{box(2,5,96,94,4,paper)}
        {single ? box(17,8,66,17,5,paper) : <>{box(6,8,42,17,5,paper)}{box(52,8,42,17,5,paper)}</>}
        {box(1,27,98,71,3,'#f5f1e9')}{box(1,27,98,8,2,paper)}
        <path d="M5 38V94H95V38 M8 38l5 5 M92 38l-5 5" opacity=".4"/>
        {box(1,73,98,16,1,color)}
        <path d="M2 76H98 M2 86H98" stroke={paper} opacity=".7"/>
      </>;
    }
    if (/plant|monstera|fiddle/.test(id)) return <>
      {disc(50,50,24,'#c6b299')}
      {Array.from({length:11},(_,i)=><g key={i} transform={`rotate(${i*137} 50 50) translate(50 50) scale(${1-i*.045})`}>
        <path d="M0 0Q-26 -21 0 -49Q24 -22 0 0Z" fill={['#81917a','#a2ae8b','#667f68'][i%3]} stroke="#455845"/>
        <path d="M0 0V-39" stroke="#dfe6cc" opacity=".75"/>
      </g>)}
    </>;
    if (/lamp|lighting/.test(id+category)) return <>
      {disc(50,50,48,'#fff6dc')}{disc(50,50,40,'none')}
      <path d="M50 10V50L16 70M50 50L84 70" opacity=".48"/>{disc(50,50,10,'#c6ac77')}
    </>;
    if (/round|stool|vase|drum|bistro|sculpture/.test(id)) return <>
      {disc(50,50,48,finish)}{disc(50,50,id.includes('vase') ? 21 : 41,'none')}
    </>;
    if (id.includes('chair-desk') || id.includes('dining-chair')) return <>
      <path d="M15 12Q50 3 85 12L95 78Q95 96 76 96H24Q5 96 5 78Z" fill={finish}/>
      <path d="M7 6Q50 -3 93 6L92 19Q50 11 8 19Z" fill={color}/>
      <path d="M12 74Q50 83 88 74" opacity=".38"/>
      {id.includes('desk') && <>{box(1,30,8,43,4,color)}{box(91,30,8,43,4,color)}</>}
    </>;
    if (category === 'seating') {
      const sectional = id.includes('lshape');
      const seats = w/h > 2.4 || sectional ? 3 : w/h > 1.5 ? 2 : 1;
      const depth = sectional ? 54 : 100;
      return <>
        {box(0,0,100,depth,6,finish)}
        {box(1,1,98,depth*.23,5,color)}
        {Array.from({length:seats},(_,i) => <g key={i}>
          {box(9+i*82/seats,depth*.24,82/seats,sectional && i===2 ? 86 : depth*.72,4,finish)}
        </g>)}
        {box(0,depth*.2,9,depth*.76,3,color)}{box(91,depth*.2,9,depth*.76,3,color)}
      </>;
    }
    if (id.includes('desk')) return <>
      {box()}{box(33,23,30,42,2,'#e2e1db')}{box(33,21,30,5,1,ink)}
      {box(36,31,24,18,1,'#898d8b')}{box(43,52,10,9,1,'none')}
      <g transform="rotate(8 18 55)">{box(9,34,15,46,1,paper)}<path d="M12 42H21 M12 49H21 M12 56H18"/></g>
      <ellipse cx="84" cy="24" rx="6" ry="13" fill={paper}/>
    </>;
    if (/tub|vanity|shower|counter/.test(id)) return <>{box()}{box(6,8,88,84,14,paper)}{disc(50,25,4,ink)}</>;
    if (id.includes('toilet')) return <>{box(0,0,100,25)}<ellipse cx="50" cy="61" rx="40" ry="38" fill={paper}/><ellipse cx="50" cy="61" rx="28" ry="26"/></>;
    if (id.includes('stove')) return <>{box()}{[25,75].map(x=><g key={x}>{disc(x,25,16)}{disc(x,75,16)}</g>)}</>;
    if (category === 'storage' || /console|shelf|nightstand|pantry|dresser/.test(id)) return <>
      {box()}{box(3,6,94,85,0,'none')}
      <path d="M0 94H100 M40 98H60" />
      {id.includes('shelf') ? <path d="M20 6V91 M40 6V91 M60 6V91 M80 6V91"/> : <path d="M3 6L97 91 M3 91L97 6" opacity=".4"/>}
    </>;
    return <>{box()}{box(4,6,92,88,2,'none')}</>;
  }
  return <g pointerEvents="none" transform={`translate(${center.join(' ')}) rotate(${item.rotationY*180/Math.PI})`}
    filter={rug ? undefined : 'url(#plan-shadow)'}>
    <g transform={`scale(${w/100} ${h/100}) translate(-50 -50)`} fill="none" stroke={ink}
      strokeWidth="1" strokeLinejoin="round" className="plan-symbol">{symbol()}</g>
  </g>;
}
