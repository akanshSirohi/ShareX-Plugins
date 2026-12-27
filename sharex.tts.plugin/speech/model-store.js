import { browserModelCache } from './browser-model-cache.js';

const LEGACY_PART_BYTES = 32 * 1024 * 1024;

function requireSize(blob, size) {
  if (blob.size !== size) throw new Error('Model file has an unexpected size. Try downloading it again.');
  return blob;
}

async function download(asset, signal, report) {
  const response = await fetch(asset.url, { signal, cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('Model download failed (HTTP ' + response.status + ').');

  let received = 0;
  let percent = 0;
  const progress = new TransformStream({
    transform(bytes, stream) {
      received += bytes.byteLength;
      if (received > asset.size) throw new Error('Model file has an unexpected size.');
      const next = Math.floor(100 * received / asset.size);
      if (next !== percent) {
        percent = next;
        report(percent / 100);
      }
      stream.enqueue(bytes);
    },
  });
  return requireSize(await new Response(response.body.pipeThrough(progress)).blob(), asset.size);
}

const uploads = new WeakMap();

function lock(name, load, signal) {
  return navigator.locks ? navigator.locks.request(name, { signal }, load) : load();
}

function findModel(files, name, size) {
  return files.find((file) => file.filename === name && file.size === size);
}

function legacyParts(files, name, size) {
  return Array.from({ length: Math.ceil(size / LEGACY_PART_BYTES) }, (_, index) =>
    findModel(files, name + '.part-' + index, Math.min(LEGACY_PART_BYTES, size - index * LEGACY_PART_BYTES)),
  );
}

function syncModel(sdk, entry, cache) {
  if (!sdk?.connectionStatus) return Promise.resolve();
  const previous = uploads.get(sdk) ?? Promise.resolve();
  const upload = previous.then(() => lock('sharex-tts-upload:' + entry.name, async () => {
    if (!sdk.connectionStatus) return;
    const current = await cache.get(entry.name);
    if (!current?.pending) return;
    const files = await sdk.listFiles();
    const size = current.blob.size;
    if (!findModel(files, entry.name, size)) {
      const saved = await sdk.createFile(current.blob, { filename: entry.name });
      if (saved.size !== size) throw new Error('ShareX saved an incomplete model file.');
    }
    await cache.put({ ...current, pending: 0 });
    for (const part of legacyParts(files, entry.name, size).filter(Boolean)) {
      await sdk.deleteFile(part.id).catch(() => {});
    }
  })).catch(() => {
    // Keep the browser copy pending for the next model access or ShareX reconnect.
  });
  uploads.set(sdk, upload);
  return upload;
}

export async function syncCachedModels(sdk, cache = browserModelCache) {
  for (const name of await cache.pendingNames()) {
    const entry = await cache.get(name);
    if (entry?.pending) await syncModel(sdk, entry, cache);
  }
}

export function createModelStore(sdk, signal, report, cache = browserModelCache) {
  return (asset) => lock('sharex-tts-load:' + asset.name, async () => {
    signal.throwIfAborted();
    const label = asset.url.split('/').pop();
    const cached = await cache.get(asset.name);
    signal.throwIfAborted();
    if (cached?.blob.size === asset.size) {
      report('Reading browser cache', label);
      if (cached.pending) void syncModel(sdk, cached, cache);
      return cached.blob;
    }

    let blob;
    let pending = 1;
    if (sdk?.connectionStatus) {
      try {
        const files = await sdk.listFiles();
        signal.throwIfAborted();
        const saved = findModel(files, asset.name, asset.size);
        if (saved) {
          report('Reading from ShareX', label);
          blob = requireSize((await sdk.readFile(saved.id)).blob, asset.size);
          pending = 0;
        } else {
          const parts = legacyParts(files, asset.name, asset.size);
          if (parts.every(Boolean)) {
            const blobs = [];
            for (const [index, part] of parts.entries()) {
              signal.throwIfAborted();
              report('Reading saved model parts', label, index / parts.length);
              blobs.push(requireSize((await sdk.readFile(part.id)).blob, part.size));
            }
            blob = new Blob(blobs);
          }
        }
      } catch {
        signal.throwIfAborted();
      }
    }

    if (!blob) {
      report('Downloading', label, 0);
      blob = await download(asset, signal, (progress) => report('Downloading', label, progress));
    }

    const entry = { name: asset.name, blob, pending };
    const stored = cache.put(entry);
    if (pending) void stored.then(() => syncModel(sdk, entry, cache));
    signal.throwIfAborted();
    return blob;
  }, signal);
}
