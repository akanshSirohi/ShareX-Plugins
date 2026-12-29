import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { createCollabSession } from 'ooxml-core/collab';
import { sharexProvider } from '../app/sharex-transport.js';

test('ShareX room sync exchanges changes only with peers holding the same room code', async () => {
  const browsers = new Map();
  const delivered = [];
  function browser() {
    const id = randomUUID();
    const events = new EventTarget();
    const sdk = {
      getMyUUID: () => id,
      getConnectionStatus: () => true,
      getAllUsers(callback) { queueMicrotask(() => callback([...browsers.keys()].map(uuid => ({ uuid })))); },
      sendMsg(target, message) {
        delivered.push([target, JSON.parse(message)[0][4]]);
        queueMicrotask(() => browsers.get(target)?.dispatchEvent(new CustomEvent('socket', { detail: ['msg_arrive', message] })));
      }
    };
    browsers.set(id, events);
    return { id, sdk, events };
  }
  const roomKey = '00112233445566778899aabbccddeeff';
  function session(client, key) {
    const provider = sharexProvider({ sdk: client.sdk, events: client.events, roomKey: key, type: 'docx' });
    return createCollabSession({ roomId: 'office-docx', provider, user: { name: 'Tester' }, autoConnect: false });
  }
  const first = session(browser(), roomKey);
  const second = session(browser(), roomKey);
  const outsider = browser();
  const other = session(outsider, 'ffeeddccbbaa99887766554433221100');
  try {
    first.connect();
    second.connect();
    other.connect();
    const a = first.doc.getText('test');
    const b = second.doc.getText('test');
    a.insert(0, 'Office ');
    for (let attempts = 0; attempts < 20 && b.toString() !== 'Office '; attempts++) await delay(10);
    assert.equal(b.toString(), 'Office ');
    b.insert(b.length, 'together');
    for (let attempts = 0; attempts < 20 && a.toString() !== 'Office together'; attempts++) await delay(10);
    assert.equal(a.toString(), 'Office together');
    assert.equal(other.doc.getText('test').toString(), '');
    assert.ok(!delivered.some(([target, action]) => target === outsider.id && action === 'data'));
  } finally {
    [first, second, other].forEach(room => room.destroy());
  }
});

