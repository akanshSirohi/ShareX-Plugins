import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createModelStore, syncCachedModels } from '../speech/model-store.js';

function fakeCache() {
  const entries = new Map();
  return {
    async get(name) { return entries.get(name); },
    async put(entry) { entries.set(entry.name, entry); },
    async pendingNames() { return [...entries.values()].filter(({ pending }) => pending).map(({ name }) => name); },
  };
}

function loader(sdk, cache) {
  return createModelStore(sdk, new AbortController().signal, () => {}, cache);
}

test('migrates a model over 64 MiB in the background and reads the browser copy first', async () => {
  const asset = { name: 'test-model.onnx', url: 'https://example.invalid/test.onnx', size: 64 * 1024 * 1024 + 1 };
  const megabyte = new Blob([new Uint8Array(1024 * 1024)]);
  const part = new Blob(Array(32).fill(megabyte));
  const files = [part, part, new Blob(['!'])].map((blob, index) => ({
    id: String(index), filename: asset.name + '.part-' + index, size: blob.size, blob,
  }));
  const read = [];
  const cache = fakeCache();
  const upload = Promise.withResolvers();
  const began = Promise.withResolvers();
  let saves = 0;
  const sdk = {
    connectionStatus: true,
    async listFiles() { return files; },
    async readFile(id) {
      read.push(id);
      return files.find((file) => file.id === id);
    },
    async createFile(blob, { filename }) {
      assert.equal(files.length, 3);
      assert.equal(blob.size, asset.size);
      began.resolve();
      await upload.promise;
      const file = { id: 'complete', filename, size: blob.size, blob };
      files.push(file);
      saves++;
      return file;
    },
    async deleteFile(id) {
      assert.ok(files.some((file) => file.id === 'complete'));
      files.splice(files.findIndex((file) => file.id === id), 1);
    },
  };

  const migrated = await loader(sdk, cache)(asset);
  assert.equal(await migrated.slice(-1).text(), '!');
  await began.promise;
  assert.equal(saves, 0);
  assert.equal(await loader(sdk, cache)(asset), migrated);
  upload.resolve();
  await syncCachedModels(sdk, cache);
  assert.deepEqual(files.map((file) => file.filename), [asset.name]);
  assert.deepEqual(read, ['0', '1', '2']);
  assert.equal(saves, 1);
});

test('reads a ShareX hit once and caches it in the browser without uploading', async () => {
  const asset = { name: 'test-model.onnx', url: 'https://example.invalid/test.onnx', size: 5 };
  const cache = fakeCache();
  let reads = 0;
  const sdk = {
    connectionStatus: true,
    async listFiles() { return [{ id: 'from-sharex', filename: asset.name, size: asset.size }]; },
    async readFile(id) {
      assert.equal(id, 'from-sharex');
      reads++;
      return { blob: new Blob(['model']) };
    },
  };
  assert.equal(await (await loader(sdk, cache)(asset)).text(), 'model');
  assert.equal(await (await loader(null, cache)(asset)).text(), 'model');
  assert.deepEqual(await cache.pendingNames(), []);
  assert.equal(reads, 1);
});

test('downloads without ShareX and retries background upload after a failed connection', async () => {
  const asset = { name: 'test-model.onnx', url: 'data:application/octet-stream,model-bytes', size: 11 };
  const cache = fakeCache();
  const sdk = {
    connectionStatus: false,
    fail: true,
    async listFiles() { return []; },
    async createFile(blob, { filename }) {
      assert.equal(filename, asset.name);
      assert.equal(await blob.text(), 'model-bytes');
      if (this.fail) throw new Error('Disconnected');
      return { size: blob.size };
    },
  };
  assert.equal(await (await loader(sdk, cache)(asset)).text(), 'model-bytes');
  assert.deepEqual(await cache.pendingNames(), [asset.name]);
  sdk.connectionStatus = true;
  await syncCachedModels(sdk, cache);
  assert.deepEqual(await cache.pendingNames(), [asset.name]);
  sdk.fail = false;
  await syncCachedModels(sdk, cache);
  assert.deepEqual(await cache.pendingNames(), []);
  await assert.rejects(loader(null, cache)({ ...asset, name: 'wrong-size.onnx', size: 12 }), /unexpected size/);
});
