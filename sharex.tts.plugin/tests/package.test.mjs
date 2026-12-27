import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import JSZip from 'jszip';

const json = async (url) => JSON.parse(await readFile(url, 'utf8'));
const root = new URL('../../', import.meta.url);

test('catalog resolves to matching installable plugin archives', async () => {
  const catalog = await json(new URL('apps.json', root));
  assert.equal(new Set(catalog.map((entry) => entry.package)).size, catalog.length);
  for (const entry of catalog) {
    const directory = new URL(entry.package + '/', root);
    assert.deepEqual(await json(new URL('config.json', directory)), entry);
    await stat(new URL('sharex_dist/' + entry.package + '.zip', directory));
  }
});

test('TTS ZIP serves workers, WASM, and Next assets under its ShareX route', async () => {
  const catalog = await json(new URL('apps.json', root));
  const plugin = catalog.find((entry) => entry.package === 'sharex.tts.plugin');
  assert.ok(plugin);
  const url = new URL(plugin.package + '/sharex_dist/' + plugin.package + '.zip', root);
  const bytes = await readFile(url);
  assert.ok(bytes.length < 25 * 1024 * 1024);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  assert.deepEqual(JSON.parse(await zip.file('config.json').async('string')), plugin);
  const html = await zip.file('index.html').async('string');
  const base = '/SharexApp/' + plugin.package.replaceAll('.', '-');
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)[^"]*)"/g)].map((match) => match[1]);
  assert.ok(assets.length > 0);
  for (const asset of assets) {
    assert.ok(asset.startsWith(base + '/_next/'), asset);
    assert.ok(zip.file(asset.slice(base.length + 1).split('?')[0]), asset);
  }
  for (const file of ['readme.md', 'app_icon.svg', 'runtime/icon.svg', 'runtime/worker.js', 'runtime/export-worker.js', 'runtime/ort.wasm.min.mjs', 'runtime/ort.webgpu.min.mjs', 'runtime/ort-wasm-simd-threaded.jsep.mjs', 'runtime/ort-wasm-simd-threaded.jsep.wasm', 'runtime/ort-wasm-simd-threaded.mjs', 'runtime/ort-wasm-simd-threaded.wasm', 'runtime/espeak-ng.wasm', 'runtime/espeak-ng.js', 'runtime/lamejs.js', 'runtime/soundtouch.js']) {
    assert.ok(zip.file(file), file);
  }
  const readme = await zip.file('readme.md').async('string');
  for (const screenshot of ['speech-studio.png', 'mobile-model-settings.png']) {
    const galleryPath = 'sharex_store_gallery/' + screenshot;
    assert.ok(readme.includes('(' + galleryPath + ')'), galleryPath);
    assert.deepEqual(await zip.file(galleryPath).async('nodebuffer'),
      await readFile(new URL(plugin.package + '/' + galleryPath, root)));
  }
  for (const file of zip.file(/\.(?:html|[cm]?js|css|json|txt|md|svg)$/)) {
    assert.doesNotMatch(await file.async('string'), /#sharex-dev-token=[a-f0-9]{64}\b/i, file.name);
  }
});
