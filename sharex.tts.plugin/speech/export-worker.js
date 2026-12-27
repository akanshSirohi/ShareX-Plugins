import { Mp3Encoder } from './lamejs.js';

function pcm(sample) {
  return Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
}

function wav(chunks, rate) {
  const size = chunks.reduce((total, chunk) => total + chunk.length * 2, 0);
  const header = new DataView(new ArrayBuffer(44));
  const text = (offset, value) => [...value].forEach((letter, index) => header.setUint8(offset + index, letter.charCodeAt(0)));
  text(0, 'RIFF'); header.setUint32(4, size + 36, true); text(8, 'WAVE'); text(12, 'fmt ');
  header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
  header.setUint32(24, rate, true); header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true); header.setUint16(34, 16, true);
  text(36, 'data'); header.setUint32(40, size, true);
  return new Blob([header.buffer, ...chunks.map((chunk) => Int16Array.from(chunk, pcm))], { type: 'audio/wav' });
}

function mp3(chunks, rate) {
  const encoder = new Mp3Encoder(1, rate, 96);
  const block = new Int16Array(1152);
  const frames = [];
  let offset = 0;
  for (const samples of chunks) {
    for (const sample of samples) {
      block[offset++] = pcm(sample);
      if (offset === block.length) {
        frames.push(encoder.encodeBuffer(block));
        offset = 0;
      }
    }
  }
  if (offset) frames.push(encoder.encodeBuffer(block.subarray(0, offset)));
  frames.push(encoder.flush());
  return new Blob(frames, { type: 'audio/mpeg' });
}

self.onmessage = ({ data: { chunks, rate, format } }) => {
  try {
    self.postMessage({ blob: format === 'mp3' ? mp3(chunks, rate) : wav(chunks, rate) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
