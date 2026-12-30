import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

test('catalog entry matches the installable Office archive and its bundled credits', async () => {
  const plugin = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  const repository = new URL('../../', import.meta.url);
  const catalog = JSON.parse(await readFile(new URL('apps.json', repository), 'utf8'));
  const entries = catalog.filter(entry => entry.package === plugin.package);
  assert.deepEqual(entries, [plugin]);
  const zip = await JSZip.loadAsync(await readFile(new URL(plugin.package + '/sharex_dist/' + plugin.package + '.zip', repository)), { checkCRC32: true });
  assert.deepEqual(JSON.parse(await zip.file('config.json').async('string')), plugin);
  const html = await zip.file('index.html').async('string');
  const base = '/SharexApp/' + plugin.package.replaceAll('.', '-');
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)[^"]*)"/g)].map(match => match[1]);
  assert.ok(assets.length > 0);
  for (const asset of assets) {
    assert.ok(asset.startsWith(base + '/_next/'), asset);
    assert.ok(zip.file(asset.slice(base.length + 1).split('?')[0]), asset);
  }
  assert.ok(!html.includes('sharex-dev-token='));
  assert.match(html, /Christopher van Rooyen/);
  assert.ok(zip.file('licenses/ooxml-core/LICENSE'));
  assert.ok(zip.file('app_icon.svg'));
  for (const format of ['docx', 'xlsx', 'pptx', 'vsdx']) {
    const route = zip.file(format + '/index.html');
    assert.ok(route, format + ' must be directly accessible in the installed plugin');
    assert.match(await route.async('string'), /Opening (document|spreadsheet|presentation|diagram)/);
  }
});
