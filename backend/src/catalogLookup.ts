const CATALOG_SYNONYMS: Record<string, string> = {
  chair: 'armchair-01',
  armchair: 'armchair-01',
  'spindle chair': 'spindle-lounge-chair',
  'lantern lamp': 'paper-lantern-floor-lamp',
  'paper lantern': 'paper-lantern-floor-lamp',
  'magnolia vase': 'magnolia-floor-vase',
  couch: 'sofa-3seat-01',
  settee: 'sofa-3seat-01',
  sofa: 'sofa-3seat-01',
  sectional: 'sofa-lshape-01',
  curtain: 'curtain-linen-01',
  curtains: 'curtain-linen-01',
  drape: 'curtain-velvet-01',
  drapes: 'curtain-velvet-01',
  tv: 'tv-console-01',
  television: 'tv-console-01',
  fridge: 'kitchen-fridge-01',
  refrigerator: 'kitchen-fridge-01',
  stove: 'kitchen-stove-01',
  oven: 'kitchen-stove-01',
  cooktop: 'kitchen-stove-01',
  sink: 'kitchen-counter-01',
  counter: 'kitchen-counter-01',
  island: 'kitchen-island-01',
  pantry: 'kitchen-pantry-01',
  stool: 'bar-stool-01',
  stools: 'bar-stool-01',
  tub: 'bath-tub-01',
  bathtub: 'bath-tub-01',
  shower: 'bath-shower-01',
  toilet: 'bath-toilet-01',
  vanity: 'bath-vanity-01',
  bed: 'bed-queen-01',
  lamp: 'floor-lamp-01',
  plant: 'plant-monstera-01',
  plants: 'plant-monstera-01',
  rug: 'rug-rect-01',
  carpet: 'rug-rect-01',
  mirror: 'mirror-floor-01',
  desk: 'desk-study-01',
  bookshelf: 'bookshelf-tall-01',
  bookcase: 'bookshelf-tall-01',
  shelf: 'bookshelf-tall-01',
  nightstand: 'nightstand-01',
  wardrobe: 'wardrobe-3door-01',
  closet: 'wardrobe-3door-01',
  dresser: 'dresser-01',
  bench: 'bench-end-01',
  ottoman: 'ottoman-01',
  sideboard: 'sideboard-01',
  buffet: 'sideboard-01',
  chaise: 'chaise-lounge-01',
  credenza: 'credenza-mcm-01',
  console: 'console-entry-01',
  vase: 'ceramic-vase', picture: 'wall-print', painting: 'wall-print', artwork: 'wall-print',
  plinth: 'sculptural-plinth-01',
  table: 'coffee-table-01',
};


type Entry = { id: string; name: string };
export function lookupItem<T extends Entry>(query: string, roomType: string, catalogue: readonly T[]): T | undefined {
  const name = query.toLowerCase().replace(/\b(cupborad|cupbord|cup board|cupbaord|cupboards)\b/g, 'cupboard')
    .replace(/\b(a|an|the|please)\b/g, '').replace(/\s+/g, ' ').trim().replace(/s$/, '');
  if (!name) return;
  const cabinet = /kitchen/i.test(roomType) ? 'kitchen-pantry-01' : /bath/i.test(roomType) ? 'bath-linen-01' : 'wardrobe-3door-01';
  const id = /^(cupboard|cabinet|almirah)$/.test(name) ? cabinet : CATALOG_SYNONYMS[name];
  return catalogue.find(item => item.id === id) ?? catalogue.find(item => item.name.toLowerCase() === name)
    ?? catalogue.find(item => item.name.toLowerCase().includes(name) || item.id.includes(name));
}

export function requestedItems(brief: string) {
  const result: { name: string; count: number }[] = [];
  const counts: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  for (const match of brief.toLowerCase().matchAll(/\b(?:add|include|place|put|insert)\s+([^.!?;]+)/g)) {
    for (const part of match[1].split(/,|\band\b/)) {
      const name = part.replace(/^\s*(?:add|include|place|put|insert)\s+/, '').split(/\s+(?:near|next to|beside|against|along|on|in|under|with|to)\s+/)[0].trim();
      if (!name) continue;
      const quantity = name.match(/^(\d+|one|two|three|four|five|six)\s+(.+)/);
      result.push({ name: quantity?.[2] ?? name, count: quantity ? counts[quantity[1]] ?? Number(quantity[1]) : 1 });
    }
  }
  return result;
}
