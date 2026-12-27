"use client";

import { useEffect, useState } from 'react';
import { MODELS, voicesFor } from '../speech/models.js';
import { KOKORO_WEIGHTS } from '../speech/kokoro-model.js';
import { runtime, useStudio } from './use-studio.js';

const DEMO = 'Somewhere above the city, the first train of the morning is already on its way. The lights flicker on, one window at a time. By the time the sun reaches the rooftops, the whole city is awake.';
const MAX_TEXT = 12000;
const ICONS = {
  play: <path d="m9 5 12 7-12 7z" fill="currentColor" strokeLinejoin="round" />,
  pause: <path d="M9 5v14m6-14v14" strokeWidth="3" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" />,
  download: <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />,
  wave: <path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4" />,
  volume: <path d="M4 9v6h4l5 4V5L8 9zm12 0c2 1.5 2 4.5 0 6m2-8c4 3 4 7 0 10" />,
  mute: <path d="M4 9v6h4l5 4V5L8 9zm12 1 5 5m0-5-5 5" />,
  text: <path d="M5 6h14M5 12h14M5 18h9" />,
};

function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>;
}

function clock(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function AudioPlayer({ take, busy, status, encoding, download }) {
  const player = take?.player;
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [format, setFormat] = useState('wav');
  const [playError, setPlayError] = useState('');
  const duration = player?.duration ?? 0;

  useEffect(() => {
    setPosition(0);
    setPlaying(false);
    setMuted(false);
    setPlayError('');
    if (!player) return;
    const update = () => {
      const time = player.currentTime();
      if (player.playing && player.complete && time >= player.duration) player.pause();
      setPosition(time);
      setPlaying(player.playing);
    };
    const timer = setInterval(update, 65);
    return () => clearInterval(timer);
  }, [player]);

  async function toggle() {
    try {
      if (player.playing) player.pause();
      else await player.play();
      setPlaying(player.playing);
      setPlayError('');
    } catch {
      setPlayError('Audio playback could not start. Try again.');
    }
  }

  const peaks = take?.peaks ?? Array(112).fill(0);
  return (
    <section className="output" aria-labelledby="output-title">
      <div className="output-head">
        <div>
          <h2 id="output-title">Audio output</h2>
          {take && <p>{take.title}</p>}
        </div>
        {take && <span className="audio-state" data-live={busy}>{busy ? 'Streaming' : take.partial ? 'Partial take' : 'Ready'}</span>}
      </div>
      <div className="wave-panel" data-filled={Boolean(take)}>
        <div className="waveform" aria-hidden="true">
          {peaks.map((peak, index) => <i key={index} data-played={index / peaks.length < position / duration} style={{ '--peak': Math.max(3, Math.min(96, Math.sqrt(peak) * 90)) + '%' }} />)}
        </div>
        <input
          className="scrub" aria-label="Seek audio" aria-valuetext={clock(position)}
          type="range" min="0" max={duration || 1} step="0.01" value={position} disabled={!take}
          onChange={(event) => { const time = Number(event.target.value); player.seek(time); setPosition(time); }}
        />
      </div>
      <div className="transport">
        <button className="play-button" aria-label={playing ? 'Pause audio' : 'Play audio'} type="button" onClick={toggle} disabled={!take}>
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <div className="time"><strong>{clock(position)}</strong><span>/</span>{clock(duration)}</div>
        <button className="volume-button" aria-label={muted ? 'Unmute audio' : 'Mute audio'} aria-pressed={muted} type="button" disabled={!take} onClick={() => {
          player.setVolume(muted ? 1 : 0); setMuted(!muted);
        }}><Icon name={muted ? 'mute' : 'volume'} /></button>
        <div className="export">
          <select aria-label="Export format" value={format} onChange={(event) => setFormat(event.target.value)}>
            <option value="wav">WAV</option><option value="mp3">MP3</option>
          </select>
          <button type="button" disabled={!take || busy || encoding} onClick={() => download(format)}>
            <Icon name="download" size={16} />{encoding ? 'Exporting…' : 'Download'}
          </button>
        </div>
      </div>
      {playError && <p className="error" role="alert">{playError}</p>}
      {status && <div className="progress">
        <div role="status"><strong>{status.phase}</strong>{status.detail && <span>{status.detail}</span>}</div>
        <progress aria-label={status.phase} max="1" value={status.progress} />
      </div>}
    </section>
  );
}

export default function Studio() {
  const studio = useStudio();
  const [model, setModel] = useState('kokoro');
  const [language, setLanguage] = useState(MODELS[model].language);
  const [voice, setVoice] = useState(() => voicesFor(model, language)[0].id);
  const [text, setText] = useState('');
  const [speed, setSpeed] = useState(1);
  const [steps, setSteps] = useState(8);
  const [kokoroCustom, setKokoroCustom] = useState(false);
  const [kokoroBackend, setKokoroBackend] = useState('wasm');
  const [kokoroWeights, setKokoroWeights] = useState('auto');
  const current = MODELS[model];
  const voices = voicesFor(model, language);

  function changeLanguage(nextModel, nextLanguage) {
    setLanguage(nextLanguage);
    setVoice(voicesFor(nextModel, nextLanguage)[0].id);
  }

  function generate() {
    if (!text.trim() || studio.busy) return;
    const name = voices.find((item) => item.id === voice).name;
    studio.generate({
      model, language, voice, text: text.trim(), speed, steps,
      kokoroBackend: kokoroCustom ? kokoroBackend : 'auto',
      kokoroWeights: kokoroCustom ? kokoroWeights : 'auto',
    }, current.name + ' · ' + name);
  }

  return (
    <main className="studio" data-debug={process.env.NODE_ENV === 'development'}>
      <header className="app-bar">
        <h1><img src={runtime('icon.svg')} alt="" width="34" height="34" />Sharex: Text To Speech</h1>
        <p className="connection" data-connected={studio.connected}><i /><span>ShareX</span>{studio.connected ? 'Connected' : 'Disconnected'}</p>
      </header>
      <section className="editor" aria-labelledby="script-title">
        <div className="section-head"><h2 id="script-title"><Icon name="text" />Script</h2>
          {text ? <button type="button" className="text-button" onClick={() => setText('')}>Clear</button> :
            <button type="button" className="text-button" onClick={() => setText(DEMO)}>Use sample</button>}
        </div>
        <textarea
          aria-labelledby="script-title" placeholder="Type or paste text to turn into speech…" maxLength={MAX_TEXT}
          value={text} onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); generate(); }
          }}
        />
        <div className="editor-footer">
          <span>{text.length.toLocaleString()} / {MAX_TEXT.toLocaleString()} characters</span>
        </div>
      </section>
      <section className="settings" aria-labelledby="voice-title">
        <h2 id="voice-title"><Icon name="wave" /> Voice settings</h2>
        <fieldset disabled={studio.busy}>
          <label className="field">Model
            <select aria-label="Model" value={model} onChange={(event) => {
              const next = event.target.value;
              setModel(next); changeLanguage(next, MODELS[next].language);
            }}>
              {Object.entries(MODELS).map(([id, value]) => <option key={id} value={id}>{value.name}</option>)}
            </select>
          </label>
          <p className="hint">{model === 'kokoro' && kokoroCustom && kokoroWeights !== 'auto' ? Math.round(KOKORO_WEIGHTS[kokoroWeights].size / 1e6) + ' MB' : current.size} on first download</p>
          <label className="field">Language
            <select aria-label="Language" value={language} onChange={(event) => changeLanguage(model, event.target.value)}>
              {Object.entries(current.languages).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="field">Voice
            <select aria-label="Voice" value={voice} onChange={(event) => setVoice(event.target.value)}>
              {voices.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.gender}</option>)}
            </select>
          </label>
          <label className="slider-field">
            <span>Speed <strong>{speed.toFixed(2)}×</strong></span>
            <input aria-label="Speed" type="range" min="0.5" max="2" step="0.05" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
          </label>
          {model === 'kokoro' && <details className="advanced">
            <summary>Advanced settings</summary>
            <label className="custom-toggle">
              <input type="checkbox" checked={kokoroCustom} onChange={(event) => setKokoroCustom(event.target.checked)} />
              Use custom settings
            </label>
            {kokoroCustom && <>
              <label className="field">Backend
                <select aria-label="Kokoro backend" value={kokoroBackend} onChange={(event) => setKokoroBackend(event.target.value)}>
                  <option value="webgpu">WebGPU</option>
                  <option value="wasm">WASM</option>
                </select>
              </label>
              <label className="field">Model weights
                <select aria-label="Kokoro model weights" value={kokoroWeights} onChange={(event) => setKokoroWeights(event.target.value)}>
                  <option value="auto">Automatic</option>
                  {Object.entries(KOKORO_WEIGHTS).map(([id, weights]) => <option key={id} value={id}>
                    {weights.label} · {Math.round(weights.size / 1e6)} MB
                  </option>)}
                </select>
              </label>
            </>}
          </details>}
          {model === 'supertonic' && <label className="slider-field">
            <span>Quality <strong>{steps} steps</strong></span>
            <input aria-label="Quality steps" type="range" min="2" max="20" step="1" value={steps} onChange={(event) => setSteps(Number(event.target.value))} />
          </label>}
        </fieldset>
        {studio.busy ?
          <button className="generate" type="button" onClick={studio.stop}><Icon name="stop" />Cancel generation</button> :
          <button className="generate" type="button" disabled={!text.trim()} onClick={generate}><Icon name="wave" />Generate speech</button>}
      </section>
      <div className="dock">
        {studio.error && <p className="error" role="alert">{studio.error}</p>}
        <AudioPlayer {...studio} />
      </div>
    </main>
  );
}
