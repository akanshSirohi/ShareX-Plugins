import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const destination = 'public/runtime';
const ort = dirname(require.resolve('onnxruntime-web/wasm'));
const espeak = require.resolve('espeak-ng');

await mkdir(destination, { recursive: true });
await Promise.all([
  ...['ort.wasm.min.mjs', 'ort.webgpu.min.mjs', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'].map(
    (name) => copyFile(join(ort, name), join(destination, name)),
  ),
  copyFile(espeak, join(destination, 'espeak-ng.js')),
  copyFile(join(dirname(espeak), 'espeak-ng.wasm'), join(destination, 'espeak-ng.wasm')),
  copyFile(require.resolve('soundtouchjs'), join(destination, 'soundtouch.js')),
  copyFile(new URL(import.meta.resolve('@breezystack/lamejs')), join(destination, 'lamejs.js')),
  copyFile('app_icon.svg', join(destination, 'icon.svg')),
  build({
    entryPoints: ['speech/worker.js', 'speech/export-worker.js'],
    outdir: destination,
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    external: ['./ort.wasm.min.mjs', './ort.webgpu.min.mjs', './espeak-ng.js', './soundtouch.js', './lamejs.js'],
  }),
]);
