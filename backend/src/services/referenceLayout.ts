import type { CatalogueItem, GenerateDesignRequest } from '../schemas.js';
import type { FurnitureInstance } from '../types.js';
import type { Region } from './roomVision.js';

type Place = (item: CatalogueItem, x: number, z: number, rotation: number,
  color?: string, support?: FurnitureInstance) => FurnitureInstance | null;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

// Translate image coordinates into a furniture group, viewed from the front
// of its main piece. Rotating the entire group preserves left/right relations.
export function placeReference(req: GenerateDesignRequest, regions: Region[], rotations: number[],
  place: Place, notes: string[]): string | undefined {
  const type = req.preferences.roomType.toLowerCase();
  const living = /living|lounge|family/.test(type);
  const sleeping = /bed|kid|nursery/.test(type);
  const dining = /dining/.test(type);
  const office = /office|study|work/.test(type);
  const kitchen = /kitchen/.test(type);
  const bathroom = /bath/.test(type);
  const find = (kind: string, min = .006) => regions.filter(r => r.kind === kind && r.area >= min);
  const item = (...ids: string[]) => ids.map(id => req.catalogue.find(i => i.id === id)).find(Boolean);
  const chairs = find('chair', living ? .018 : .012);
  const tables = find('table', .004);
  const beds = find('bed', .02);
  const sofas = find('sofa', .01);
  // A low, cushion-covered sofa can be classified as a bed, particularly
  // when a chair occludes it. Require context before making this substitution.
  const seating = sofas[0] ?? (living && chairs.length && beds.length > 1 ? beds[0] : undefined);
  const main = living ? seating : sleeping ? beds[0] : dining ? tables[0]
    : office ? find('desk')[0] ?? tables[0] : kitchen ? find('counter')[0] ?? find('sink')[0]
    : bathroom ? find('sink')[0] ?? find('bathtub')[0] : undefined;
  if (!main || main.area < .02) return;
  const wide = main.width > .75 || sofas.some(s => Math.abs(s.x-main.x) > .27);
  const primary = living ? [wide ? 'sofa-lshape-01' : 'sofa-3seat-01','sofa-3seat-01']
    : sleeping ? [/kid|nursery/.test(type) ? 'bed-single-01' : wide ? 'bed-king-01' : 'bed-queen-01','bed-queen-01','bed-single-01']
    : dining ? [wide ? 'dining-table-01' : 'dining-table-small-01','dining-table-01']
    : office ? ['desk-study-01'] : kitchen ? ['kitchen-counter-01']
    : [main.kind === 'bathtub' ? 'bath-tub-01' : 'bath-vanity-01'];

  // Try the closest footprint and position first. Existing geometry checks
  // can reject a wall, e.g. a plant or a wardrobe in front of a window.
  let anchor: FurnitureInstance | null = null;
  let rotation = 0;
  const center = seating && !sofas.length ? .5 : clamp(main.x,.25,.75);
  for (const id of new Set(primary)) {
    const piece = item(id);
    if (!piece) continue;
    for (const angle of rotations) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const span = Math.abs(cos) > .5 ? req.room.width : req.room.length;
      const depth = Math.abs(cos) > .5 ? req.room.length : req.room.width;
      const forward = dining ? 0 : (piece.dimensions.depth-depth)/2+.08;
      const bound = (span-piece.dimensions.width)/2-.08;
      if (bound < 0) continue;
      const offset = clamp((center-.5)*span,-bound,bound);
      anchor = place(piece,req.room.width/2+cos*offset-sin*forward,
        req.room.length/2+sin*offset+cos*forward,angle,main.color);
      if (anchor) { rotation = angle; break; }
    }
    if (anchor) break;
  }
  if (!anchor) return;
  const base = anchor;
  const halfW = base.dimensions.width/2, halfD = base.dimensions.depth/2;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const span = Math.abs(cos) > .5 ? req.room.width : req.room.length;
  const side = (r: Region) => r.x < center ? -1 : 1;
  const relative = (r: Region) => (r.x-center)*span;
  const matched = [base.name], skipped: string[] = [];
  function add(piece: CatalogueItem | undefined, r: Region, positions: number[][], support?: FurnitureInstance) {
    if (!piece) { skipped.push(r.kind); return; }
    for (const [across,forward,turn=0] of positions) {
      const placed = place(piece, base.position.x+cos*across-sin*forward,
        base.position.z+sin*across+cos*forward, rotation+turn,
        r.kind === 'plant' ? piece.defaultColor : r.color, support);
      if (placed) { matched.push(piece.name); return placed; }
    }
    skipped.push(piece.name);
  }

  const lamps = find('lamp', .004).filter(r => r.y > .25);
  const supported = new Set<Region>();
  if (sleeping) {
    for (const sign of [-1,1]) {
      const table = tables.find(t => side(t) === sign && Math.abs(t.x-center) > .15);
      const lamp = lamps.find(l => side(l) === sign && Math.abs(l.x-center) > .15);
      if (!table && !lamp) continue;
      const stand = item('nightstand-01','side-table-01');
      if (!stand) continue;
      const x = sign*(halfW+stand.dimensions.width/2+.1);
      const z = stand.dimensions.depth/2-halfD;
      const placed = add(stand,table ?? lamp!,[[x,z],[x,z+.35],[x,z+.9]]);
      if (lamp && placed) {
        supported.add(lamp);
        add(item('table-lamp-01'),lamp,[[0,0]],placed);
      }
    }
  }
  if (living && tables[0]) {
    const t = tables[0];
    const round = t.width < .32 || t.width/t.height < 2.3;
    const coffee = item(round ? 'round-coffee-table-01' : 'coffee-table-01','coffee-table-01');
    const gap = halfD + (coffee?.dimensions.depth ?? .6)/2 + .4;
    add(coffee,t,[[clamp(relative(t),-.6,.6),gap],[0,gap],[0,gap-.2]]);
  }
  if (dining && chairs.length) {
    // Touching chairs can form one mask per side. Estimate pairs only for
    // wide clusters on both sides, and disclose this inference in the preview.
    const paired = chairs.length === 2 && chairs.every(c => c.width > .29)
      && side(chairs[0]) !== side(chairs[1]);
    const count = paired ? 4 : Math.min(6,chairs.length);
    if (paired) notes.push('Estimated four chairs from two wide seating groups.');
    const chair = item('dining-chair-01');
    const gap = halfD+(chair?.dimensions.depth ?? .5)/2+.12;
    for (let i=0; i<count; i++) {
      const row = i%2 ? -1 : 1;
      const cols = row === 1 ? Math.ceil(count/2) : Math.floor(count/2);
      const x = (Math.floor(i/2)-(cols-1)/2)*Math.max(.6,2*halfW/cols);
      const r = chairs.find(c => side(c) === Math.sign(x)) ?? chairs[i%chairs.length];
      add(chair,r,[[x,row*gap,row===1 ? Math.PI : 0]]);
    }
  } else if (office || living || sleeping) {
    const seats = chairs.filter((r,i) => !chairs.slice(0,i).some(c => Math.abs(c.x-r.x)<.1 && Math.abs(c.y-r.y)<.2));
    for (const chair of seats.slice(0,3)) {
      const seat = office ? item('chair-desk-01') : item('armchair-01','spindle-lounge-chair');
      const gap = halfD + (seat?.dimensions.depth ?? .7)/2 + (living ? (tables.length ? 1.9 : 1.1) : .15);
      const x = clamp(relative(chair),-halfW,halfW);
      const flank = side(chair)*(halfW+.55);
      const positions = [[x,gap,Math.PI],[flank,halfD+.85,side(chair)*Math.PI/2]];
      if (!office && Math.abs(chair.x-center) > .28) positions.reverse();
      add(seat,chair,positions);
    }
  }
  const rug = find('rug')[0];
  if (rug) {
    const distance = living ? halfD+1 : sleeping ? halfD : 0;
    add(item(living && rug.area > .1 ? 'rug-living-01' : 'rug-rect-01','rug-rect-01'),rug,
      [[clamp(relative(rug),-.85,.85),distance],[0,distance],[0,halfD]]);
  }
  const plants = find('plant',.006);
  const extras: Record<string,string> = {
    plant:'plant-fiddle-01',lamp:'floor-lamp-01',shelf:'bookshelf-tall-01',mirror:'mirror-floor-01',
    wardrobe:'wardrobe-3door-01',dresser:'dresser-01',bench:'bench-end-01',ottoman:'ottoman-01',
    cabinet: kitchen ? 'kitchen-pantry-01' : 'credenza-mcm-01', sideboard:'sideboard-01',
    fridge:'kitchen-fridge-01', stove:'kitchen-stove-01', island:'kitchen-island-01',
    shower:'bath-shower-01', bathtub:'bath-tub-01', toilet:'bath-toilet-01',tv:'tv-console-01',
  };
  const seen: Region[] = [];
  for (const r of regions) {
    if (r === main || !extras[r.kind] || supported.has(r) || r.area < .006) continue;
    if (r.kind === 'lamp' && r.y < .25) continue; // Ceiling fixtures are not floor lamps.
    if (r.kind === 'mirror' && r.height < .35) continue;
    if (/^(fridge|stove|island)$/.test(r.kind) && !kitchen) continue;
    if (/^(shower|bathtub|toilet)$/.test(r.kind) && !bathroom) continue;
    if (seen.some(s => s.kind === r.kind && Math.abs(s.x-r.x)<.14)) continue;
    if (r.kind === 'tv' && /\b(?:no|without) (?:a )?tv\b/i.test(req.preferences.brief)) continue;
    seen.push(r);
    const piece = r.kind === 'plant' ? item(r === plants[0] ? 'plant-fiddle-01' : 'plant-monstera-01','plant-monstera-01')
      : item(extras[r.kind]);
    const flank = side(r)*(halfW+(piece?.dimensions.width ?? .6)/2+.18);
    const along = side(r)*Math.max(Math.abs(flank),Math.abs(relative(r)));
    const front = Math.max(0,(r.y-main.y)*3);
    const positions = [[along,front],[flank,front],[flank,halfD+1],[flank,halfD+1.85]];
    if (r.kind === 'tv') positions.unshift([0,(Math.abs(cos)>.5 ? req.room.length : req.room.width)-halfD-.45,Math.PI]);
    if (['bench','ottoman','island'].includes(r.kind)) positions.unshift([0,halfD+(piece?.dimensions.depth ?? .6)/2+.55]);
    add(piece,r,positions);
  }
  notes.push('Matched from the photo · ' + matched.join(', ') + '.');
  if (skipped.length) notes.push('Could not fit within the catalog, space, item limit or budget · ' + skipped.join(', ') + '.');
  return 'Photo layout with ' + base.name + ' as the main piece. Distances are estimated to fit your room.';
}
