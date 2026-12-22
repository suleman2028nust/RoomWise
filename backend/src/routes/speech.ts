import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { raw, Router } from 'express';

const folder = resolve(__dirname, '../../models/whisper-tiny.en');
const installed = () => process.env.VERCEL !== '1' && ['config.json','generation_config.json','tokenizer.json','tokenizer_config.json',
  'preprocessor_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']
  .every(name => existsSync(resolve(folder, name)));

async function loadSpeechModel() {
  const {env, pipeline} = await import('@huggingface/transformers');
  env.allowRemoteModels = false;
  env.useFSCache = false;
  return pipeline('automatic-speech-recognition', folder, {
    local_files_only: true, dtype: 'q8', device: 'cpu',
    session_options: {intraOpNumThreads: 1, interOpNumThreads: 1},
  });
}

let recognizer: ReturnType<typeof loadSpeechModel> | undefined;
let busy = false;
export const speechRouter = Router();

speechRouter.get('/', (_req, res) => {
  res.json({available: installed()});
});

// Signed 16-bit little-endian mono at 16 kHz. Never log, persist or forward audio.
speechRouter.post('/', raw({type:'application/octet-stream',limit:16*16000*2,inflate:false}), async (req,res) => {
  res.set('Cache-Control','no-store');
  const bytes = req.body;
  if (!Buffer.isBuffer(bytes) || bytes.length % 2 || bytes.length < 6400) {
    res.status(400).json({error:'Expected 16 kHz mono PCM audio.'});
    return;
  }
  if (!installed()) {
    const error = process.env.VERCEL === '1'
      ? 'Server speech transcription is unavailable on this deployment.'
      : 'Local speech model missing. Run npm run setup:speech in the backend.';
    res.status(503).json({error});
    return;
  }
  if (busy) {
    res.status(429).json({error:'Voice is still processing another recording. Please try again.'});
    return;
  }
  const samples = new Float32Array(bytes.length / 2);
  let energy = 0;
  for (let i=0; i<samples.length; i++) {
    const value = bytes.readInt16LE(i*2)/32768;
    samples[i] = value;
    energy += value*value;
  }
  if (Math.sqrt(energy/samples.length) < .001) {
    res.json({text:''});
    return;
  }
  busy = true;
  try {
    recognizer ??= loadSpeechModel();
    const transcribe = await recognizer;
    const result = await transcribe(samples,{max_new_tokens:80,do_sample:false});
    const text = (Array.isArray(result) ? result[0] : result).text.trim();
    res.json({text:/^\[.*\]$|^\(.*\)$/.test(text) ? '' : text});
  } catch (error) {
    recognizer = undefined;
    console.error('[speech] Recognition failed',error instanceof Error ? error.message : 'Unknown error');
    res.status(503).json({error:'Local speech recognition failed. Check the backend speech model.'});
  } finally {
    busy = false;
  }
});

speechRouter.use((err: {status?:number}, _req: import('express').Request, res: import('express').Response,
  next: import('express').NextFunction) => {
  if (err.status === 413) res.status(413).json({error:'Please use a shorter recording.'});
  else next(err);
});
