import { changeTempo } from './tempo.js';
import { supertonicPassages } from './split-text.js';
import * as ort from './ort.wasm.min.mjs';

import { SUPERTONIC_LANGUAGES } from './models.js';

class UnicodeProcessor {
  constructor(indexer) { this.indexer = indexer; }
  preprocessText(text, lang) {
    if (!Object.hasOwn(SUPERTONIC_LANGUAGES, lang)) throw new Error(`Unsupported language: ${lang}`);
    text = text.normalize('NFKD');
    text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');
    const replacements = {'–':'-','‑':'-','—':'-','_':' ','“':'"','”':'"','‘':"'",'’':"'",'´':"'",'`':"'",'[':' ',']':' ','|':' ','/':' ','#':' ','→':' ','←':' ','@':' at '};
    for (const [a,b] of Object.entries(replacements)) text = text.replaceAll(a,b);
    text = text.replace(/[♥☆♡©\\]/g,'').replace(/e\.g\.,/g,'for example, ').replace(/i\.e\.,/g,'that is, ');
    text = text.replace(/\s+([,.!?;:])/g,'$1').replace(/\s+/g,' ').trim();
    if (!/[.!?;:,'"')\]}…。」』】〉》›»]$/.test(text)) text += '.';
    return `<${lang}>${text}</${lang}>`;
  }
  call(textList, langList) {
    const codes = textList.map((text,i) => Array.from(this.preprocessText(text,langList[i]), ch=>ch.codePointAt(0)));
    const maxLen = Math.max(...codes.map(c=>c.length));
    const textIds = codes.map(c => Array.from({length:maxLen}, (_,i) => i<c.length ? (this.indexer[c[i]] ?? -1) : 0));
    const textMask = codes.map(c => [Array.from({length:maxLen}, (_,i)=>i<c.length?1:0)]);
    return {textIds,textMask};
  }
}

async function loadVoiceStyle(blob) {
  const data = JSON.parse(await blob.text());
  const ttl = data.style_ttl;
  const dp = data.style_dp;
  const flat = value => value.flat(Infinity);
  return {
    ttl:new ort.Tensor('float32',Float32Array.from(flat(ttl.data)),ttl.dims),
    dp:new ort.Tensor('float32',Float32Array.from(flat(dp.data)),dp.dims)
  };
}

const SESSION_OPTIONS = {executionProviders:['wasm'],graphOptimizationLevel:'all'};
async function loadTextToSpeech(read,onProgress=()=>{}) {
  // Single-threaded WASM works on ordinary localhost and static hosts without COOP/COEP headers.
  ort.env.wasm.numThreads = 1;
  const json = async path => JSON.parse(await (await read(path)).text());
  onProgress('Loading configuration', 6);
  const cfgs = await json("onnx/tts.json");
  const indexer = await json("onnx/unicode_indexer.json");
  const paths = [
    ['duration_predictor','Duration predictor',18],
    ['text_encoder','Text encoder',34],
    ['vector_estimator','Vector estimator',50],
    ['vocoder','Vocoder',74]
  ];
  const sessions = {};
  for (const [key,label,progress] of paths) {
    onProgress(`Loading ${label}`,progress);
    const file = await read("onnx/" + key + ".onnx");
    sessions[key] = await ort.InferenceSession.create(await file.arrayBuffer(),SESSION_OPTIONS);
  }
  onProgress('Ready',100);
  return new TextToSpeech(cfgs,new UnicodeProcessor(indexer),sessions);
}

function mask(length,maxLen) { return [Array.from({length:maxLen},(_,i)=>i<length?1:0)]; }

class TextToSpeech {
  constructor(cfgs,processor,sessions) {
    this.cfgs=cfgs;this.processor=processor;this.sessions=sessions;this.sampleRate=cfgs.ae.sample_rate;
  }
  async infer(text,lang,style,steps,onProgress) {
    const {textIds,textMask}=this.processor.call([text],[lang]);
    const text_ids=new ort.Tensor('int64',BigInt64Array.from(textIds[0],x=>BigInt(x)),[1,textIds[0].length]);
    const text_mask=new ort.Tensor('float32',Float32Array.from(textMask[0][0]),[1,1,textIds[0].length]);
    const durationOut=await this.sessions.duration_predictor.run({text_ids,style_dp:style.dp,text_mask});
    const duration=Number(durationOut.duration.data[0]);
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Supertonic predicted an invalid audio duration.');
    if (duration > 120) throw new Error('Supertonic predicted more than two minutes of audio. Shorten the passage.');
    const enc=await this.sessions.text_encoder.run({text_ids,style_ttl:style.ttl,text_mask});
    const cfg=this.cfgs;
    const chunkSize=cfg.ae.base_chunk_size*cfg.ttl.chunk_compress_factor;
    const latentLen=Math.max(1,Math.ceil(Math.floor(duration*this.sampleRate)/chunkSize));
    const latentDim=cfg.ttl.latent_dim*cfg.ttl.chunk_compress_factor;
    const count=latentLen*latentDim;
    const noise=new Float32Array(count);
    for (let i=0;i<count;i+=2) {
      const u1=Math.max(0.0001,Math.random()),u2=Math.random();
      const r=Math.sqrt(-2*Math.log(u1)),theta=2*Math.PI*u2;
      noise[i]=r*Math.cos(theta);if(i+1<count)noise[i+1]=r*Math.sin(theta);
    }
    const latent_mask=new ort.Tensor('float32',Float32Array.from(mask(latentLen,latentLen)[0]),[1,1,latentLen]);
    const total_step=new ort.Tensor('float32',Float32Array.of(steps),[1]);
    let xt=new ort.Tensor('float32',noise,[1,latentDim,latentLen]);
    for(let i=0;i<steps;i++) {
      const current_step=new ort.Tensor('float32',Float32Array.of(i),[1]);
      const result=await this.sessions.vector_estimator.run({noisy_latent:xt,text_emb:enc.text_emb,style_ttl:style.ttl,latent_mask,text_mask,current_step,total_step});
      xt.dispose();
      current_step.dispose();
      xt=result.denoised_latent;
      onProgress?.(i+1,steps);
    }
    const result=await this.sessions.vocoder.run({latent:xt});
    const expected=Math.floor(duration*this.sampleRate);
    const samples = result.wav_tts.data.slice(0, expected);
    for (const tensor of [text_ids, text_mask, durationOut.duration, enc.text_emb, latent_mask, total_step, xt, result.wav_tts]) {
      tensor.dispose();
    }
    return samples;
  }
}

export async function createSupertonic(read, status) {
  const engine = await loadTextToSpeech(read, status);
  engine.voices = new Map();
  return engine;
}

export async function renderSupertonic(engine, settings, read, progress, emit) {
  const { text, language, voice, speed, steps } = settings;
  if (!engine.voices.has(voice)) {
    engine.voices.set(voice, await loadVoiceStyle(await read('voice_styles/' + voice + '.json')));
  }
  const style = engine.voices.get(voice);
  const passages = supertonicPassages(text, language);
  for (const [index, passage] of passages.entries()) {
    progress(index, passages.length, 0, steps);
    const audio = await engine.infer(passage, language, style, steps,
      step => progress(index, passages.length, step, steps));
    if (!audio.length) throw new Error('Supertonic returned an empty passage.');
    const samples = await changeTempo(audio, speed, engine.sampleRate);
    if (index === passages.length - 1) {
      emit(samples);
    } else {
      const padded = new Float32Array(samples.length + Math.round(engine.sampleRate * 0.3));
      padded.set(samples);
      emit(padded);
    }
  }
}
