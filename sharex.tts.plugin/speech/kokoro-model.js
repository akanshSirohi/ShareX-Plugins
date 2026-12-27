export const KOKORO_WEIGHTS = {
  fp32: { path: 'onnx/model.onnx', size: 325532232, label: 'FP32' },
  mixed: { path: 'onnx/model_uint8.onnx', size: 177464632, label: 'mixed precision' },
  quantized: { path: 'onnx/model_quantized.onnx', size: 92361116, label: '8-bit' },
};

export function kokoroWasmProfiles(memory) {
  const profiles = [];
  if (Number.isFinite(memory)) {
    if (memory >= 8) profiles.push(KOKORO_WEIGHTS.fp32);
    if (memory >= 4) profiles.push(KOKORO_WEIGHTS.mixed);
  }
  return [...profiles, KOKORO_WEIGHTS.quantized];
}

export function kokoroProfiles({ backend = 'auto', weights = 'auto', memory, webgpu }) {
  if (backend === 'webgpu' && !webgpu) throw new Error('WebGPU is unavailable in this browser. Choose WASM.');
  const selected = weights === 'auto' ? null : KOKORO_WEIGHTS[weights];
  const profiles = [];
  if (webgpu && (backend === 'auto' || backend === 'webgpu')) {
    profiles.push({ weights: selected ?? KOKORO_WEIGHTS.fp32, backend: 'webgpu' });
  }
  if (backend !== 'webgpu') {
    const wasm = selected ? [selected] : kokoroWasmProfiles(memory);
    profiles.push(...wasm.map((profile) => ({ weights: profile, backend: 'wasm' })));
  }
  return profiles;
}
