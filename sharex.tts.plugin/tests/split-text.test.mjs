import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import createEspeak from 'espeak-ng';
import { kokoroSegments, punctuatePhonemes, splitKokoroPhonemes } from '../speech/kokoro-text.js';
import { splitLongText, supertonicPassages } from '../speech/split-text.js';

test('short scripts stay in one synthesis segment', () => {
  const text = 'Hello, world. Does this work? Yes, it does!';
  assert.deepEqual(kokoroSegments(text, 'en-us'), [{ text }]);
  assert.deepEqual(splitLongText(text, 'en', 300), [text]);
  assert.equal(punctuatePhonemes(text, 'hello\nworld\ndoes this work\nyes\nit does\n'), text.toLowerCase());
});

test('explicit Kokoro pauses and bounded long inputs still split correctly', () => {
  assert.deepEqual(kokoroSegments('First. [0.5s] Second.', 'en-us'), [
    { text: 'First.' }, { silence: 0.5 }, { text: 'Second.' },
  ]);
  const sentence = 'Speech generation works without splitting at each period.';
  const long = Array(13).fill(sentence).join(' ');
  const chunks = splitLongText(long, 'en', 300);
  assert.equal(chunks.length, 3);
  assert.ok(chunks.every((chunk) => chunk.length <= 300));
  assert.equal(chunks.join(' '), long);
  const japanese = '言'.repeat(121);
  assert.deepEqual(splitLongText(japanese, 'ja', 120), ['言'.repeat(120), '言']);
});

const first = "Flat white and cafe latte are both espresso-based drinks with milk. However, they differ clearly in the amount and texture of the milk, as well as in overall flavor balance. A flat white is designed to highlight the espresso. It uses a very thin layer of finely textured microfoam, creating a smooth and almost flat surface. As a result, the coffee's rich flavor and aroma remain more pronounced.";
const second = 'The drink is also typically served in a smaller cup with less milk than a latte. In contrast, a cafe latte contains a higher proportion of steamed milk. It also has a thicker foam layer, which gives it a creamier and milder character. This softens the bitterness and acidity of the espresso. Because of this, it is an approachable and widely enjoyed milk-based coffee.';

test('Supertonic matches the web demo coffee passages and preserves every word', () => {
  const script = first + ' ' + second;
  const parts = supertonicPassages(script, 'en');
  assert.deepEqual(parts.map(part => part.length), [225, 251, 287]);
  assert.ok(parts.every(part => part.endsWith('.')));
  assert.equal(parts.join(' '), script);
});

test('Supertonic keeps short scripts intact and respects long script paragraphs', () => {
  const short = 'Hello.\n\nHow are you?';
  assert.deepEqual(supertonicPassages(short, 'en'), [short]);
  assert.deepEqual(supertonicPassages('言'.repeat(121), 'ko'), ['言'.repeat(120), '言']);
  assert.deepEqual(supertonicPassages('Intro.\n\n' + first, 'en')[0], 'Intro.');
});

test('Kokoro splits the coffee example after the fifth complete sentence', async () => {
  const text = first + ' ' + second;
  assert.deepEqual(kokoroSegments(text, 'en-us'), [{ text }]);
  const wasmBinary = await readFile(new URL('../node_modules/espeak-ng/dist/espeak-ng.wasm', import.meta.url));
  const espeak = await createEspeak({
    wasmBinary, arguments: ['--phonout', 'phonemes', '-q', '--ipa', '-v', 'en-us', '--', text],
  });
  const phonemes = punctuatePhonemes(text, espeak.FS.readFile('phonemes', { encoding: 'utf8' }));
  const boundary = [...phonemes.matchAll(/\./g)][4].index + 1;
  const chunks = splitKokoroPhonemes(phonemes);
  assert.deepEqual(chunks, [phonemes.slice(0, boundary), phonemes.slice(boundary).trimStart()]);
  assert.ok(chunks.every((chunk) => Array.from(chunk).length <= 510));
});

test('Kokoro prefers clause punctuation and keeps Unicode boundaries', () => {
  assert.deepEqual(splitKokoroPhonemes('first, second phrase', 14), ['first,', 'second phrase']);
  assert.deepEqual(splitKokoroPhonemes('one two three', 8), ['one two', 'three']);
  assert.deepEqual(splitKokoroPhonemes('😀😀😀', 2), ['😀😀', '😀']);
});
