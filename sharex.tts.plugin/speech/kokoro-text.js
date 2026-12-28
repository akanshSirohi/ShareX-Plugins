import { splitLongText } from './split-text.js';

const PUNCTUATION = { '、': ', ', '。': '. ', '，': ', ', '：': ': ', '；': '; ', '！': '! ', '？': '? ' };
const PAUSE_MARKER = /^(\d+(?:\.\d+)?)s$/;
const TOKEN_LIMIT = 510;

export function kokoroSegments(text, language) {
  const normalized = text.replace(/[、。，：；！？]/gu, (mark) => PUNCTUATION[mark]);
  return normalized.split(/\[(\d+(?:\.\d+)?s)\]/g).flatMap((segment, index) => {
    if (index % 2) return [{ silence: Math.min(Number(segment.match(PAUSE_MARKER)[1]), 10) }];
    return splitLongText(segment, language, 1200).map((text) => ({ text }));
  });
}

export function punctuatePhonemes(text, phonemes) {
  const clauses = phonemes.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const marks = Array.from(text.matchAll(/[.,;:!?…]+(?=["'”’)]*(?:\s|$))/gu), ([mark]) => mark);
  const terminal = text.match(/([.,;:!?…]+)["'”’)]*$/u)?.[1] ?? '';
  if (clauses.length === marks.length || (!terminal && clauses.length === marks.length + 1)) {
    return clauses.map((clause, index) => clause + (marks[index] ?? '')).join(' ');
  }
  return clauses.join(', ') + (clauses.length ? terminal : '');
}


export function splitKokoroPhonemes(phonemes, limit = TOKEN_LIMIT) {
  const points = Array.from(phonemes);
  const chunks = [];
  for (let start = 0; start < points.length;) {
    let end = Math.min(start + limit, points.length);
    if (end < points.length) {
      let sentence = 0;
      let clause = 0;
      let word = 0;
      for (let boundary = end; boundary > start; boundary--) {
        if (!/\s/u.test(points[boundary])) continue;
        word ||= boundary;
        let last = boundary - 1;
        while (last > start && /["'”’)]/u.test(points[last])) last--;
        if (/[.!?…]/u.test(points[last])) {
          sentence = boundary;
          break;
        }
        if (/[,;:]/u.test(points[last])) clause ||= boundary;
      }
      end = sentence || clause || word || end;
    }
    const chunk = points.slice(start, end).join('').trim();
    if (chunk) chunks.push(chunk);
    start = end;
    while (start < points.length && /\s/u.test(points[start])) start++;
  }
  return chunks;
}
