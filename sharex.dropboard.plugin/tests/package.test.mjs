import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

test('installable static export contains metadata and serves assets under the plugin route', async () => {
  const plugin = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  const root = new URL('../../', import.meta.url);
  const catalog = JSON.parse(await readFile(new URL('apps.json', root), 'utf8'));
  assert.deepEqual(catalog.filter((entry) => entry.package === plugin.package), [plugin]);
  const zip = await JSZip.loadAsync(await readFile(new URL(`${plugin.package}/sharex_dist/${plugin.package}.zip`, root)));
  assert.deepEqual(JSON.parse(await zip.file('config.json').async('string')), plugin);
  assert.ok(zip.file('readme.md'));
  assert.ok(zip.file('app_icon.svg'));
  assert.ok(zip.file('sharex_store_gallery/desktop.png'));
  assert.ok(zip.file('sharex_store_gallery/mobile.png'));
  const html = await zip.file('index.html').async('string');
  const base = `/SharexApp/${plugin.package.replaceAll('.', '-')}`;
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)[^"]*)"/g)].map((match) => match[1]);
  assert.ok(assets.length > 0);
  for (const asset of assets) {
    assert.ok(asset.startsWith(`${base}/_next/`), asset);
    assert.ok(zip.file(asset.slice(base.length + 1).split('?')[0]), asset);
  }
  for (const entry of Object.values(zip.files)) {
    if (!entry.dir && /\.(html|js|css|json|txt)$/.test(entry.name)) {
      assert.ok(!(await entry.async('string')).includes('sharex-dev-token='), entry.name);
    }
  }
});
