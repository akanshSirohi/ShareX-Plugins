import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { transportProvider } from 'ooxml-core/collab';

const protocol = 'sharex-office-1';
const maxBytes = 6 * 1024 * 1024;
const uuid = /^[a-f0-9-]{36}$/i;
const nonce = () => bytesToHex(crypto.getRandomValues(new Uint8Array(16)));

function encode(data) {
  let text = '';
  for (let start = 0; start < data.length; start += 32768) {
    text += String.fromCharCode(...data.subarray(start, start + 32768));
  }
  return btoa(text);
}

export function sharexProvider({ sdk, events, roomKey, type }) {
  const self = sdk.getMyUUID();
  const key = hexToBytes(roomKey);
  const peers = new Map();
  let handlers;
  let challenge;
  const sign = fields => hmac(sha256, key, utf8ToBytes(JSON.stringify(fields)));
  const send = (target, action, proof, payload = '') => {
    const fields = [protocol, type, self, target, action, challenge, proof, payload];
    sdk.sendMsg(target, JSON.stringify([fields, bytesToHex(sign(fields))]));
  };
  const hello = target => { if (uuid.test(target) && target !== self) send(target, 'hello', ''); };

  function receive(raw) {
    if (!handlers || !sdk.getConnectionStatus() || typeof raw !== 'string' || raw.length > maxBytes * 4 / 3 + 512) return;
    try {
      const [fields, fingerprint] = JSON.parse(raw);
      if (!Array.isArray(fields) || fields.length !== 8 || typeof fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(fingerprint)) return;
      const [version, format, sender, target, action, remoteChallenge, proof, payload] = fields;
      if (version !== protocol || format !== type || target !== self || sender === self ||
          !uuid.test(sender) || !/^[0-9a-f]{32}$/.test(remoteChallenge) || typeof payload !== 'string') return;
      const expected = sign(fields);
      const actual = hexToBytes(fingerprint);
      let difference = 0;
      for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index];
      if (difference) return;
      if (action === 'hello') {
        send(sender, 'ack', remoteChallenge);
        return;
      }
      if (proof !== challenge) return;
      if (action === 'ack') {
        if (peers.get(sender) === remoteChallenge) return;
        peers.set(sender, remoteChallenge);
        send(sender, 'ack', remoteChallenge);
        handlers.peer?.();
      } else if (action === 'data' && peers.get(sender) === remoteChallenge) {
        handlers.message(Uint8Array.from(atob(payload), char => char.charCodeAt(0)));
      }
    } catch (error) {
      if (error?.name !== 'SyntaxError' && error?.name !== 'InvalidCharacterError' && error?.name !== 'TypeError') handlers.error(error);
    }
  }

  const announce = () => {
    const current = handlers;
    challenge = nonce();
    peers.clear();
    handlers.open();
    sdk.getAllUsers(users => {
      if (handlers === current && sdk.getConnectionStatus() && Array.isArray(users)) users.forEach(user => hello(user.uuid));
    });
  };
  const listener = ({ detail: [action, data] }) => {
    if (action === 'msg_arrive') receive(data);
    if (action === 'user_arrive' && sdk.getConnectionStatus()) hello(data?.uuid);
    if (action === 'user_left') peers.delete(data?.uuid);
    if (action === 'close') { peers.clear(); handlers?.close(); }
    if (action === 'open' || action === 'reconnect') announce();
  };

  return transportProvider({
    maxMessageBytes: maxBytes,
    transport: {
      connect(next) {
        handlers = next;
        events.addEventListener('socket', listener);
        if (sdk.getConnectionStatus()) announce();
      },
      send(data) {
        if (!sdk.getConnectionStatus() || !peers.size) return;
        if (data.length > maxBytes) {
          handlers.error(new Error('This update is too large for ShareX live sync. Save a copy to share it.'));
          return;
        }
        const payload = encode(data);
        for (const [target, proof] of peers) send(target, 'data', proof, payload);
      },
      disconnect() {
        events.removeEventListener('socket', listener);
        peers.clear();
        handlers = undefined;
      }
    }
  });
}
