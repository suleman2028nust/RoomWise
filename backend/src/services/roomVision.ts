import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import type { InferenceSession } from 'onnxruntime-node';

// SegFormer B0, ADE20K zero-based labels. Adjacent equivalent labels share
// a mask so a table or a chair is not counted twice at a class boundary.
const labels: Record<number, string> = {
  0:'wall', 3:'floor', 7:'bed', 10:'cabinet', 15:'table', 17:'plant',
  19:'chair', 23:'sofa', 24:'shelf', 27:'mirror', 28:'rug', 30:'chair',
  31:'chair', 33:'desk', 35:'wardrobe', 36:'lamp', 37:'bathtub',
  44:'dresser', 45:'counter', 47:'sink', 50:'fridge', 62:'shelf',
  64:'table', 65:'toilet', 69:'bench', 70:'counter', 71:'stove',
  73:'island', 75:'chair', 89:'tv', 97:'ottoman', 99:'sideboard',
  110:'stool', 118:'stove', 125:'plant', 145:'shower',
};

export interface Region {
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  area: number;
  color: string;
}

const model = resolve(__dirname, '../../models/segformer-b0.onnx');
const size = 512;
let session: Promise<InferenceSession> | undefined;
let queue = Promise.resolve();

// Limit peak memory and CPU to a single inference even for concurrent requests.
export function detectFurniture(image: Buffer): Promise<Region[] | undefined> {
  if (process.env.VERCEL === '1' || !existsSync(model)) return Promise.resolve(undefined);
  const job = queue.then(() => segment(image));
  queue = job.then(() => {}, () => {});
  return job.catch(error => {
    console.warn('[RoomWise] Local segmentation unavailable:', error.message);
    session = undefined;
    return undefined;
  });
}

async function segment(image: Buffer) {
  const ort = await import('onnxruntime-node');
  session ??= ort.InferenceSession.create(model, {
    executionProviders: ['cpu'], intraOpNumThreads: 1, interOpNumThreads: 1,
  });
  const network = await session;
  const raw = await sharp(image,{limitInputPixels:32_000_000,pages:1}).rotate()
    .resize(size,size,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const input = new Float32Array(size*size*3);
  const mean = [.485,.456,.406], std = [.229,.224,.225];
  for (let i = 0; i < raw.length; i++) {
    const channel = i%3;
    input[channel*size*size + Math.floor(i/3)] = (raw[i]/255 - mean[channel]) / std[channel];
  }
  const result = await network.run({[network.inputNames[0]]: new ort.Tensor('float32',input,[1,3,size,size])});
  const output = result[network.outputNames[0]];
  const [,classes,h,w] = output.dims;
  const logits = output.data as Float32Array;
  const mask: (string | undefined)[] = [];
  for (let i = 0; i < w*h; i++) {
    let best = 0;
    for (let c = 1; c < classes; c++) {
      if (logits[c*w*h+i] > logits[best*w*h+i]) best = c;
    }
    mask.push(labels[best]);
  }
  output.dispose();
  return regions(mask,w,h,raw);
}

// Find disconnected instances (e.g. left and right nightstands). Coordinates
// describe the photograph, not absolute distances on the floor.
function regions(mask: (string | undefined)[], w: number, h: number, raw: Buffer) {
  const found: Region[] = [];
  for (let start = 0; start < mask.length; start++) {
    const kind = mask[start];
    if (!kind) continue;
    mask[start] = undefined;
    const group = [start];
    let left = w, right = 0, top = h, bottom = 0, sx = 0, sy = 0;
    const rgb = [0,0,0];
    for (let k = 0; k < group.length; k++) {
      const i = group[k], x = i%w, y = Math.floor(i/w);
      left = Math.min(x,left); right = Math.max(x,right);
      top = Math.min(y,top); bottom = Math.max(y,bottom);
      sx += x+.5; sy += y+.5;
      const offset = (Math.floor((y+.5)*size/h)*size + Math.floor((x+.5)*size/w))*3;
      for (let c = 0; c < 3; c++) rgb[c] += raw[offset+c];
      for (let row = Math.max(y-1,0); row <= Math.min(y+1,h-1); row++) {
        for (let col = Math.max(x-1,0); col <= Math.min(x+1,w-1); col++) {
          const next = row*w+col;
          if (mask[next] === kind) {
            group.push(next);
            mask[next] = undefined;
          }
        }
      }
    }
    const n = group.length, area = n/(w*h);
    if (area < .002) continue;
    found.push({kind, x:sx/n/w, y:sy/n/h, width:(right-left+1)/w,
      height:(bottom-top+1)/h, area,
      color:'#'+rgb.map(v=>Math.round(v/n).toString(16).padStart(2,'0')).join('')});
  }
  return found.sort((a,b) => b.area-a.area);
}
