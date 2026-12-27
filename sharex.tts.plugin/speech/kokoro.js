import { changeTempo } from './tempo.js';
import * as ort from './ort.wasm.min.mjs';
import { kokoroProfiles } from './kokoro-model.js';
import { tokenize } from './kokoro-tokenizer.js';
import { kokoroSegments, punctuatePhonemes, splitKokoroPhonemes } from './kokoro-text.js';
import { trimWaveform } from './trim-waveform.js';

const SAMPLE_RATE = 24000;
let phonemizer;

async function phonemize(text, language) {
  phonemizer ??= Promise.all([
    import('./espeak-ng.js'),
    WebAssembly.compileStreaming(fetch(new URL('espeak-ng.wasm', import.meta.url))),
  ]);
  const [{ default: createEspeak }, module] = await phonemizer;
  const espeak = await createEspeak({
    arguments: ['--phonout', 'phonemes', '-q', '--ipa', '-v', language, '--', text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')],
    instantiateWasm(imports, ready) {
      const instance = new WebAssembly.Instance(module, imports);
      ready(instance, module);
      return instance.exports;
    },
    print() {},
    printErr() {},
  });
  return punctuatePhonemes(text, espeak.FS.readFile('phonemes', { encoding: 'utf8' }));
}

export async function createKokoro(read, status, { kokoroBackend = 'auto', kokoroWeights = 'auto' }) {
  let adapter;
  if (kokoroBackend === 'auto' || kokoroBackend === 'webgpu') {
    try {
      adapter = await navigator.gpu?.requestAdapter();
    } catch {
      // A browser can expose WebGPU even when an adapter is unavailable.
    }
  }

  const profiles = kokoroProfiles({
    backend: kokoroBackend, weights: kokoroWeights, memory: navigator.deviceMemory, webgpu: Boolean(adapter),
  });
  for (const [index, profile] of profiles.entries()) {
    const { weights, backend } = profile;
    const gpu = backend === 'webgpu';
    const label = gpu ? 'WebGPU' : 'WASM';
    const bytes = await (await read(weights.path)).arrayBuffer();
    status('Loading Kokoro ' + weights.label + ' on ' + label);
    try {
      const runtime = gpu ? await import('./ort.webgpu.min.mjs') : ort;
      if (gpu) {
        runtime.env.wasm.numThreads = 1;
        runtime.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
        runtime.env.webgpu.adapter = adapter;
      } else {
        runtime.env.wasm.numThreads = 0;
      }
      const session = await runtime.InferenceSession.create(bytes, {
        executionProviders: [gpu ? 'webgpu' : 'wasm'],
      });
      return { session, Tensor: runtime.Tensor, sampleRate: SAMPLE_RATE, voices: new Map() };
    } catch (error) {
      if (index === profiles.length - 1) throw error;
    }
  }
}

export async function renderKokoro(engine, settings, read, progress, emit) {
  if (!engine.voices.has(settings.voice)) {
    const bytes = await (await read('voices/' + settings.voice + '.bin')).arrayBuffer();
    engine.voices.set(settings.voice, new Float32Array(bytes));
  }
  const voice = engine.voices.get(settings.voice);
  const segments = [];
  for (const segment of kokoroSegments(settings.text, settings.language)) {
    if (segment.silence !== undefined) segments.push(segment);
    else {
      const phonemes = await phonemize(segment.text, settings.language);
      for (const chunk of splitKokoroPhonemes(phonemes)) segments.push({ tokens: tokenize(chunk) });
    }
  }

  for (const [index, segment] of segments.entries()) {
    progress(index, segments.length);
    if (segment.silence !== undefined) {
      const duration = segment.silence / settings.speed;
      if (duration) emit(new Float32Array(Math.round(duration * SAMPLE_RATE)));
      continue;
    }

    const { tokens } = segment;
    const row = (tokens.length - 1) * 256;
    const ids = BigInt64Array.from([0, ...tokens, 0], BigInt);
    const input_ids = new engine.Tensor('int64', ids, [1, ids.length]);
    const style = new engine.Tensor('float32', voice.subarray(row, row + 256), [1, 256]);
    const speed = new engine.Tensor('float32', Float32Array.of(1), [1]);
    const { waveform } = await engine.session.run({ input_ids, style, speed });
    const trimmed = trimWaveform(waveform.data);
    for (const tensor of [input_ids, style, speed, waveform]) tensor.dispose();
    const samples = await changeTempo(trimmed, settings.speed, SAMPLE_RATE);
    if (samples.length) emit(samples);
  }
}
