import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import JSZip from 'jszip';

const root = fileURLToPath(new URL('../', import.meta.url));
const plugin = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));
const zip = new JSZip();

async function addDirectory(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await addDirectory(absolute, relative + '/');
    else if (entry.isFile()) zip.file(relative, await readFile(absolute));
  }
}

await addDirectory(path.join(root, 'out'));
await addDirectory(path.join(root, 'sharex_store_gallery'), 'sharex_store_gallery/');
if (!zip.file('index.html')) throw new Error('Static export is missing index.html');
for (const filename of ['config.json', 'readme.md', 'app_icon.svg']) {
  zip.file(filename, await readFile(path.join(root, filename)));
}
for (const name of [
  'ooxml-core', 'ooxml-ui', 'docx-core', 'docx-react-viewer',
  '@christophervr/xlsx-core', '@christophervr/xlsx-react-viewer',
  'pptx-react-viewer', 'visio-react-viewer', '@noble/hashes',
  'lucide-react', '@fontsource-variable/plus-jakarta-sans', 'yjs', 'y-websocket', 'gsap', '@ai-sdk/react', 'ai', 'sharex-sdk'
]) {
  const directory = path.join(root, 'node_modules', name);
  const notices = (await readdir(directory)).filter(filename => /^(licen[cs]e|notice|third-party-licenses|ofl)(\.|$)/i.test(filename));
  for (const filename of notices) {
    zip.file('licenses/' + name + '/' + filename, await readFile(path.join(directory, filename)));
  }
}
zip.file('licenses/react-bits/LICENSE', await readFile(path.join(root, 'licenses', 'react-bits.txt')));
const output = path.join(root, 'sharex_dist', plugin.package + '.zip');
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log('Plugin ZIP:', output);
