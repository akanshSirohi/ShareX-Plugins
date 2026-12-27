"use client";

import { useEffect, useRef, useState } from 'react';
import SharexSDK from 'sharex-sdk';
import config from '../config.json';
import { createModelStore, syncCachedModels } from '../speech/model-store.js';
import { SpeechPlayback, waveformPeaks } from '../speech/playback.js';

const development = process.env.NODE_ENV === 'development';
export const runtime = (file) => (development ? '' : '/SharexApp/' + config.package.replaceAll('.', '-')) + '/runtime/' + file;

export function useStudio() {
  const sdk = useRef(null);
  const worker = useRef(null);
  const exporting = useRef(null);
  const job = useRef(null);
  const playback = useRef(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [take, setTake] = useState(null);
  const [error, setError] = useState('');
  const [encoding, setEncoding] = useState(false);

  useEffect(() => {
    let disposed = false;
    try {
      const connection = new SharexSDK({
        public_data: {},
        preserve_session_id: true,
        ...(development ? { development: { package_name: config.package } } : {}),
      });
      sdk.current = connection;
      connection.init((event) => {
        if (disposed) return;
        if (event === 'open' || event === 'reconnect') {
          setConnected(true);
          void syncCachedModels(connection);
        }
        if (event === 'close' || event === 'error') setConnected(false);
      });
    } catch (failure) {
      setError(failure.message);
    }
    return () => {
      disposed = true;
      sdk.current?.disconnect();
      job.current?.abort();
      worker.current?.instance.terminate();
      worker.current = null;
      exporting.current?.terminate();
      playback.current?.dispose();
    };
  }, []);

  function stop() {
    job.current?.abort();
    job.current = null;
    worker.current?.instance.terminate();
    worker.current = null;
    if (playback.current) {
      playback.current.complete = true;
      playback.current.pause();
    }
    setBusy(false);
    setStatus(null);
    setTake((previous) => previous && { ...previous, partial: true });
  }

  function generate(settings, title) {
    if (job.current) return;
    playback.current?.dispose();
    const player = new SpeechPlayback();
    playback.current = player;
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setTake(null);
    setError('');
    setBusy(true);
    setStatus({ phase: 'Preparing model' });

    const fail = (message) => {
      if (signal.aborted) return;
      stop();
      setError(message);
    };
    const report = (phase, detail, progress) => {
      if (!signal.aborted) setStatus({ phase, detail, progress });
    };
    const load = createModelStore(sdk.current, signal, report);
    try {
      const engineKey = settings.model === 'kokoro'
        ? [settings.model, settings.kokoroBackend, settings.kokoroWeights].join(':')
        : settings.model;
      if (worker.current?.key !== engineKey) {
        worker.current?.instance.terminate();
        worker.current = { key: engineKey, instance: new Worker(runtime('worker.js'), { type: 'module' }) };
      }
      const { instance } = worker.current;
      instance.onerror = (event) => fail(event.message || 'The speech worker could not start.');
      instance.onmessage = async ({ data }) => {
        if (signal.aborted) return;
        switch (data.type) {
          case 'asset':
            try {
              const blob = await load(data.asset);
              if (!signal.aborted) instance.postMessage({ type: 'asset', id: data.id, blob });
            } catch (failure) {
              if (!signal.aborted) instance.postMessage({ type: 'asset', id: data.id, error: failure.message });
            }
            break;
          case 'status':
            report(data.message);
            break;
          case 'progress': {
            const detail = [
              data.count > 1 ? 'Segment ' + (data.index + 1) + ' of ' + data.count : '',
              data.steps ? 'Step ' + data.step + ' of ' + data.steps : '',
            ].filter(Boolean).join(' · ');
            report('Generating speech', detail, (data.index + (data.steps ? data.step / data.steps : 0)) / data.count);
            break;
          }
          case 'audio':
            player.add(data.samples, data.rate);
            setTake({ player, title, peaks: waveformPeaks(player.chunks, player.duration, player.rate) });
            break;
          case 'done':
            player.complete = true;
            job.current = null;
            setBusy(false);
            setStatus(null);
            break;
          case 'error':
            fail(data.message);
            break;
        }
      };
      instance.postMessage({ type: 'render', settings });
    } catch (failure) {
      fail(failure.message);
    }
  }

  function download(format) {
    if (!take || exporting.current) return;
    setError('');
    setEncoding(true);
    let instance;
    const finish = () => {
      instance?.terminate();
      exporting.current = null;
      setEncoding(false);
    };
    try {
      instance = new Worker(runtime('export-worker.js'), { type: 'module' });
      exporting.current = instance;
      instance.onerror = () => {
        finish();
        setError('Audio export worker could not start.');
      };
      instance.onmessage = ({ data }) => {
        finish();
        if (data.error) {
          setError(data.error);
          return;
        }
        const url = URL.createObjectURL(data.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'sharex-speech.' + format;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      };
      const { chunks, rate } = take.player;
      instance.postMessage({ chunks: chunks.map(({ samples }) => samples), rate, format });
    } catch (failure) {
      finish();
      setError(failure.message);
    }
  }

  return { connected, status, busy, take, error, encoding, generate, stop, download };
}
