import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const folder = new URL('../models/whisper-tiny.en/', import.meta.url);
const source = 'https://huggingface.co/Xenova/whisper-tiny.en/resolve/79fb389fc764e7c395bd330e9531d9d32ada7049/';
const files = {
  'config.json': null, 'generation_config.json': null, 'preprocessor_config.json': null,
  'tokenizer.json': null, 'tokenizer_config.json': null,
  'onnx/encoder_model_quantized.onnx': '8cc3c6f8563d1b3fbd2c5af9f64c2bed8b020bc593c402d1ef53b9f08fbf1b90',
  'onnx/decoder_model_merged_quantized.onnx': 'dbb2e063b7fbc41d9803b9698f93ecb035c50cbb3fb87b56cb131e4a5eb99059',
};
await mkdir(new URL('onnx/',folder), {recursive:true});
for (const [name, digest] of Object.entries(files)) {
  const valid = data => {
    if (digest) return createHash('sha256').update(data).digest('hex') === digest;
    try { return Boolean(JSON.parse(data.toString())); } catch { return false; }
  };
  const file = new URL(name,folder);
  if (await readFile(file).then(valid, () => false)) continue;
  console.log('Fetching',name);
  const response = await fetch(source+name,{signal:AbortSignal.timeout(120000)});
  if (!response.ok) throw new Error('Speech model download failed with HTTP '+response.status);
  const data = Buffer.from(await response.arrayBuffer());
  if (!valid(data)) throw new Error('Invalid speech model file '+name);
  await writeFile(file,data);
}
console.log('Local English speech model ready.');
