import * as ort from './ort.wasm.min.mjs';
import { modelAsset } from './assets.js';
import { createKokoro, renderKokoro } from './kokoro.js';
import { createSupertonic, renderSupertonic } from './supertonic.js';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;

const engines = { kokoro: [createKokoro, renderKokoro], supertonic: [createSupertonic, renderSupertonic] };
const assets = new Map();
let engine;
let nextAsset = 0;
let rendering = false;

function readAsset(model, path) {
  const asset = modelAsset(model, path);
  const id = ++nextAsset;
  return new Promise((resolve, reject) => {
    assets.set(id, { resolve, reject });
    self.postMessage({ type: 'asset', id, asset });
  });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'asset') {
    const request = assets.get(data.id);
    assets.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.blob);
    return;
  }
  if (data.type !== 'render' || rendering) return;

  rendering = true;
  try {
    const { model } = data.settings;
    const [create, render] = engines[model];
    const read = (path) => readAsset(model, path);
    const status = (message) => self.postMessage({ type: 'status', message });
    engine ??= await create(read, status, data.settings);
    let count = 0;
    const emit = (samples) => {
      count += samples.length;
      self.postMessage({ type: 'audio', samples, rate: engine.sampleRate }, [samples.buffer]);
    };
    const progress = (index, count, step, steps) => self.postMessage({ type: 'progress', index, count, step, steps });
    await render(engine, data.settings, read, progress, emit);
    if (!count) throw new Error('No speech was generated. Check the text and selected language.');
    self.postMessage({ type: 'done' });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  } finally {
    rendering = false;
  }
};
