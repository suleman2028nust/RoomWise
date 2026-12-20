import sharp from 'sharp';
import { detectFurniture, type Region } from './roomVision.js';
import type { GenerateDesignRequest } from '../schemas.js';

type RGB = [number, number, number];
type Sample = { rgb: RGB; x: number; y: number };
const size = 48;
const distance = (a: RGB, b: RGB) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
const hex = (rgb: RGB) => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');

// Cluster nearby colors before choosing a swatch so highlights and JPEG noise
// don't overwhelm a large painted surface. Return the original mean in the bin.
function dominant(samples: Sample[], weight: (c: RGB) => number = () => 1): RGB {
  const bins = new Map<number, { sum: RGB; count: number; score: number }>();
  for (const {rgb} of samples) {
    const key = (rgb[0] >> 5) * 64 + (rgb[1] >> 5) * 8 + (rgb[2] >> 5);
    const bin = bins.get(key) ?? {sum: [0, 0, 0] as RGB, count: 0, score: 0};
    rgb.forEach((v,i) => bin.sum[i] += v);
    bin.count++;
    bin.score += weight(rgb);
    bins.set(key, bin);
  }
  const best = [...bins.values()].sort((a,b) => b.score - a.score)[0];
  return best.sum.map(v => v / best.count) as RGB;
}

export interface Reference {
  count: number;
  wall: string;
  floor: string;
  fabric: string;
  accent: string;
  focus: number;
  broad: boolean;
  regions?: Region[];
}

export async function readReferences(images: GenerateDesignRequest['images'], matchLayout = true): Promise<Reference | undefined> {
  const photos: Sample[][] = [];
  let layoutPhoto: Buffer | undefined;
  // Decode sequentially, only the first frame. Never pass arbitrary vector
  // formats to the rasterizer even when a client mislabels the MIME type.
  for (const image of images) {
    try {
      const data = Buffer.from(image.data, 'base64');
      if (data.length > 5 * 1024 * 1024) continue;
      const decoder = sharp(data, { limitInputPixels: 32_000_000, pages: 1 });
      const {format} = await decoder.metadata();
      if (!['jpeg', 'png', 'webp', 'gif'].includes(format)) continue;
      const raw = await decoder.rotate().resize(size,size,{fit:'fill'}).toColourspace('srgb').ensureAlpha().raw().toBuffer();
      const pixels: Sample[] = [];
      for (let i = 0; i < raw.length; i += 4) {
        if (raw[i+3] < 128) continue;
        pixels.push({rgb:[raw[i],raw[i+1],raw[i+2]], x: (i/4 % size + .5)/size, y: (Math.floor(i/4/size)+.5)/size});
      }
      if (pixels.length) {
        photos.push(pixels);
        if (matchLayout && image.purpose === 'room-photo') layoutPhoto ??= data;
      }
    } catch {
      // Count only readable photos, keeping any usable references in the batch.
    }
  }
  if (!photos.length) return;
  const profiles = photos.map(analyzePhoto);
  const combined = photos.length === 1 ? profiles[0] : analyzePhoto(photos.flat());
  const regions = layoutPhoto && await detectFurniture(layoutPhoto);
  return {
    ...combined, count: photos.length, regions,
    focus: profiles.reduce((sum, photo) => sum + photo.focus, 0) / photos.length,
    broad: profiles.filter(photo => photo.broad).length >= photos.length / 2,
  };
}

function analyzePhoto(pixels: Sample[]) {
  function region(from: number, to: number) {
    const band = pixels.filter(p => p.y >= from && p.y < to);
    return band.length ? band : pixels;
  }
  const wall = dominant(region(0,.32));
  const floor = dominant(region(.8,1));
  const middle = region(.32,.8);
  const foreground = (rgb: RGB) => Math.min(1, distance(rgb,wall)/100, distance(rgb,floor)/70);
  const fabric = dominant(middle, rgb => .1 + foreground(rgb));
  const accent = dominant(pixels, rgb => (.04 + Math.min(1,distance(rgb,fabric)/90)) *
    (1 + (Math.max(...rgb)-Math.min(...rgb))/35));
  let mass = 0, moment = 0;
  for (const p of middle) {
    const weight = foreground(p.rgb);
    mass += weight;
    moment += p.x * weight;
  }
  return {
    wall: hex(wall), floor: hex(floor), fabric: hex(fabric), accent: hex(accent),
    focus: mass > middle.length * .06 ? Math.max(.32, Math.min(.68, moment/mass)) : .5,
    broad: mass > middle.length * .48,
  };
}
