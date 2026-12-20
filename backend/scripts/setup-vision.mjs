import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const url = 'https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512/resolve/main/onnx/model_quantized.onnx';
const sha256 = '9a98d6daf3d926869ab8cc4c2ed7374a2bc23b889bb7ca3b0915d15e3c4756bb';
const folder = new URL('../models/', import.meta.url);
const file = new URL('segformer-b0.onnx', folder);
const valid = data => data && createHash('sha256').update(data).digest('hex') === sha256;
if (!valid(await readFile(file).catch(() => null))) {
  const source = process.argv[2];
  let data;
  if (source) data = await readFile(source);
  else {
    const response = await fetch(url, {signal: AbortSignal.timeout(60000)});
    if (!response.ok) throw new Error('Model download failed with HTTP ' + response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (!valid(data)) throw new Error('Unexpected SegFormer model checksum');
  await mkdir(folder, {recursive:true});
  await writeFile(file, data);
}
console.log('Verified local SegFormer B0 weights.');
