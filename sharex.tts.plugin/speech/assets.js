import { KOKORO_WEIGHTS } from './kokoro-model.js';

const KOKORO = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/';
const SUPERTONIC = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/aafc6e32416a594460b32413efc49d7fe4ce6d46/';

const supertonicSizes = {
  'onnx/tts.json': 8253,
  'onnx/unicode_indexer.json': 277676,
  'onnx/duration_predictor.onnx': 3700147,
  'onnx/text_encoder.onnx': 36416150,
  'onnx/vector_estimator.onnx': 256534781,
  'onnx/vocoder.onnx': 101424195,
  'voice_styles/F1.json': 292046,
  'voice_styles/F2.json': 292423,
  'voice_styles/F3.json': 290794,
  'voice_styles/F4.json': 291808,
  'voice_styles/F5.json': 291479,
  'voice_styles/M1.json': 291748,
  'voice_styles/M2.json': 292055,
  'voice_styles/M3.json': 290198,
  'voice_styles/M4.json': 291522,
  'voice_styles/M5.json': 291469,
};

export function modelAsset(model, path) {
  const kokoro = model === 'kokoro';
  const weights = Object.values(KOKORO_WEIGHTS).find((profile) => profile.path === path);
  const size = kokoro
    ? (weights?.size ?? (/^voices\/[a-z_]+\.bin$/.test(path) ? 522240 : undefined))
    : supertonicSizes[path];
  if (!size) throw new Error('Unknown model file.');
  return {
    size,
    url: (kokoro ? KOKORO : SUPERTONIC) + path,
    name: (kokoro ? 'kokoro-1939ad2' : 'supertonic-aafc6e3') + '-' + path.replaceAll('/', '-'),
  };
}
