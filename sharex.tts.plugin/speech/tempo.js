export async function changeTempo(samples, tempo, sampleRate) {
  if (tempo === 1 || !samples.length) return samples;
  const { SimpleFilter, SoundTouch } = await import('./soundtouch.js');
  const output = new Float32Array(Math.max(1, Math.round(samples.length / tempo)));
  const source = {
    extract(target, frames, position) {
      for (let index = 0; index < frames; index++) {
        const value = samples[position + index] ?? 0;
        target[index * 2] = value;
        target[index * 2 + 1] = value;
      }
      return frames;
    },
  };
  const touch = new SoundTouch();
  touch.stretch.setParameters(sampleRate, 0, 0, 8);
  touch.tempo = tempo;
  const filter = new SimpleFilter(source, touch);
  const block = new Float32Array(4096);
  for (let offset = 0; offset < output.length;) {
    const count = filter.extract(block, Math.min(block.length / 2, output.length - offset));
    if (!count) break;
    for (let index = 0; index < count; index++) output[offset + index] = block[index * 2];
    offset += count;
  }
  return output;
}
