import assert from 'node:assert/strict';
import test from 'node:test';
import { modelAsset } from '../speech/assets.js';
import { KOKORO_WEIGHTS, kokoroProfiles, kokoroWasmProfiles } from '../speech/kokoro-model.js';

test('Kokoro WASM chooses descending weight profiles by device memory', () => {
  const { fp32, mixed, quantized } = KOKORO_WEIGHTS;
  assert.deepEqual(kokoroWasmProfiles(8), [fp32, mixed, quantized]);
  assert.deepEqual(kokoroWasmProfiles(4), [mixed, quantized]);
  for (const memory of [undefined, 0.5, 2, NaN, Infinity]) {
    assert.deepEqual(kokoroWasmProfiles(memory), [quantized]);
  }
  for (const profile of Object.values(KOKORO_WEIGHTS)) {
    assert.equal(modelAsset('kokoro', profile.path).size, profile.size);
  }
  assert.equal(modelAsset('kokoro', 'voices/af_heart.bin').size, 522240);
  assert.throws(() => modelAsset('kokoro', 'onnx/unknown.onnx'), /Unknown model file/);
});


test('manual Kokoro profiles honor the selected backend and model weights', () => {
  const { fp32, mixed, quantized } = KOKORO_WEIGHTS;
  assert.deepEqual(kokoroProfiles({ backend: 'webgpu', weights: 'quantized', webgpu: true }), [
    { backend: 'webgpu', weights: quantized },
  ]);
  assert.deepEqual(kokoroProfiles({ backend: 'wasm', weights: 'fp32', memory: 1, webgpu: true }), [
    { backend: 'wasm', weights: fp32 },
  ]);
  assert.deepEqual(kokoroProfiles({ backend: 'wasm', memory: 4, webgpu: true }), [
    { backend: 'wasm', weights: mixed }, { backend: 'wasm', weights: quantized },
  ]);
  assert.throws(() => kokoroProfiles({ backend: 'webgpu' }), /WebGPU is unavailable/);
});
