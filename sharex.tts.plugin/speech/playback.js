export class SpeechPlayback {
  chunks = [];
  duration = 0;
  rate = 0;
  playing = false;
  complete = false;
  volume = 1;
  position = 0;
  next = 0;
  sources = new Set();

  add(samples, rate) {
    this.rate = rate;
    const start = this.duration;
    this.duration += samples.length / rate;
    this.chunks.push({ samples, start, end: this.duration });
    if (this.playing) this.schedule();
  }

  async play() {
    if (!this.context) {
      this.context = new AudioContext();
      this.gain = this.context.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.context.destination);
    }
    await this.context.resume();
    if (this.disposed) return;
    this.playing = true;
    this.seek(this.complete && this.position >= this.duration ? 0 : this.position);
  }

  schedule() {
    while (this.next < this.chunks.length) {
      const { samples, start, end } = this.chunks[this.next++];
      const offset = Math.max(0, this.position - start);
      if (start + offset >= end) continue;
      const source = this.context.createBufferSource();
      source.buffer = this.context.createBuffer(1, samples.length, this.rate);
      source.buffer.copyToChannel(samples, 0);
      source.connect(this.gain);
      this.sources.add(source);
      source.onended = () => {
        this.sources.delete(source);
        source.disconnect();
      };
      const now = this.context.currentTime;
      const time = this.anchor + start + offset;
      if (time < now) this.anchor += now - time + 0.015;
      source.start(this.anchor + start + offset, offset);
    }
  }

  currentTime() {
    return this.playing
      ? Math.min(this.duration, Math.max(this.position, this.context.currentTime - this.anchor))
      : this.position;
  }

  seek(time) {
    this.stopSources();
    this.position = Math.min(time, this.duration);
    this.next = this.chunks.findIndex(({ end }) => end > this.position);
    if (this.next === -1) this.next = this.chunks.length;
    if (this.playing) {
      this.anchor = this.context.currentTime + 0.025 - this.position;
      this.schedule();
    }
  }

  pause() {
    this.position = this.currentTime();
    this.playing = false;
    this.stopSources();
  }

  setVolume(value) {
    this.volume = value;
    if (this.gain) this.gain.gain.value = value;
  }

  stopSources() {
    for (const source of this.sources) source.stop();
    this.sources.clear();
  }

  dispose() {
    this.disposed = true;
    this.pause();
    this.context?.close().catch(() => {});
  }
}

export function waveformPeaks(chunks, duration, rate, count = 112) {
  const peaks = Array(count).fill(0);
  if (!duration) return peaks;
  for (const { samples, start } of chunks) {
    for (let index = 0; index < samples.length; index += 16) {
      const bin = Math.min(count - 1, Math.floor((start + index / rate) * count / duration));
      peaks[bin] = Math.max(peaks[bin], Math.abs(samples[index]));
    }
  }
  return peaks;
}
