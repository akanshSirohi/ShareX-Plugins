export function splitLongText(text, language, limit) {
  const input = text.trim().replace(/\s+/gu, ' ');
  if (!input) return [];
  if (Array.from(input).length <= limit) return [input];

  const segmenter = new Intl.Segmenter(language === 'na' ? undefined : language, { granularity: 'sentence' });
  const chunks = [];
  let pending = '';
  for (const { segment } of segmenter.segment(input)) {
    let points = Array.from(segment.trim());
    if (pending && Array.from(pending).length + 1 + points.length > limit) {
      chunks.push(pending);
      pending = '';
    }

    while (points.length > limit) {
      let boundary = limit;
      while (boundary > limit / 2 && !/\s/u.test(points[boundary])) boundary--;
      if (boundary <= limit / 2) boundary = limit;
      chunks.push(points.slice(0, boundary).join('').trim());
      points = points.slice(boundary);
    }
    const tail = points.join('').trim();
    if (tail) pending = pending ? pending + ' ' + tail : tail;
  }
  if (pending) chunks.push(pending);
  return chunks;
}

export function supertonicPassages(text, language) {
  const limit = ['ko', 'ja'].includes(language) ? 120 : 300;
  const script = text.trim();
  if (Array.from(script).length <= limit) return script ? [script] : [];
  return script.split(/\n\s*\n/u).flatMap(paragraph => splitLongText(paragraph, language, limit));
}
