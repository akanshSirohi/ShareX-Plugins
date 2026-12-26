import { useEffect, useRef, useState } from "react";
import SharexSDK from "sharex-sdk";
import plugin from "../config.json";
import { readImage, validImageData } from "./image-drop";
import { clearStoredDrops } from "./clear-history";

export const development = process.env.NODE_ENV === "development";
export const kinds = { text: "Text", link: "Link", code: "Code", image: "Image" };
export const maxLength = 8000;
export const everyone = "everyone";
const storageKey = development ? "dropboard.dev" : "dropboard";

function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(storageKey + "." + key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(storageKey + "." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function makeId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0")).join("");
}

export function webLink(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function isRecipient(drop, id) {
  return drop.toId === id || (Array.isArray(drop.toIds) && drop.toIds.includes(id));
}

export function useDropboard() {
  const [device, setDevice] = useState(null);
  const [peers, setPeers] = useState([]);
  const [status, setStatus] = useState(development ? "Pair with ShareX" : "Connecting");
  const [ready, setReady] = useState(false);
  const [drops, setDrops] = useState([]);
  const [pins, setPins] = useState([]);
  const [sending, setSending] = useState(false);
  const [openingImage, setOpeningImage] = useState("");
  const [clearing, setClearing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const session = useRef(null);
  const [identityVersion, setIdentityVersion] = useState(0);

  useEffect(() => {
    let active = true;
    let reading = false;
    let refreshPending = false;
    let databaseReady = false;
    let sdk;
    const saved = readLocal("device", null);
    const mobile = /Android|iPhone|Mobile/i.test(navigator.userAgent);
    const identity = saved || {
      id: makeId(),
      name: (mobile ? "Phone" : "Computer") + " " + makeId().slice(0, 4).toUpperCase(),
    };
    writeLocal("device", identity);
    setDevice(identity);
    setPins(readLocal("pins", []));
    const current = { identity, database: null, pending: false };
    session.current = current;

    function refreshDrops() {
      if (!databaseReady || !sdk.connectionStatus || current.cleanup?.running) return;
      if (reading) {
        refreshPending = true;
        return;
      }
      reading = true;
      current.database.find("drops", (result) => {
        if (!active || !databaseReady) return;
        reading = false;
        if (current.cleanup) {
          const cleanup = current.cleanup;
          cleanup.running = true;
          const isActive = () => active && current.cleanup === cleanup && sdk.connectionStatus;
          const finish = (error) => {
            if (!isActive()) return;
            current.cleanup = null;
            setClearing(false);
            refreshPending = false;
            refreshDrops();
            cleanup.finish(error);
            for (const peer of cleanup.peers) {
              try {
                sdk.sendMsg(peer.uuid, "dropboard:refresh");
              } catch {
                // The next poll will refresh the peer's history.
              }
            }
          };
          if (result.status !== "success" || !Array.isArray(result.data)) {
            finish(new Error("Could not read shared history."));
          } else {
            clearStoredDrops(current, result.data, isActive).then(() => finish(), finish);
          }
          return;
        }
        if (result.status === "success" && Array.isArray(result.data)) {
          const matching = result.data.filter((drop) =>
            drop && typeof drop.id === "string" && Object.hasOwn(kinds, drop.kind) &&
            typeof drop.body === "string" && Number.isFinite(drop.createdAt) &&
            Math.abs(drop.createdAt) <= 8.64e15 &&
            (drop.fromId === identity.id || isRecipient(drop, identity.id)));
          setDrops([...new Map(matching.map((drop) => [drop.id, drop])).values()]
            .sort((left, right) => right.createdAt - left.createdAt));
        }
        if (refreshPending) {
          refreshPending = false;
          refreshDrops();
        }
      });
    }

    function refreshPeers() {
      sdk.getAllUsers((users) => {
        if (!active || !sdk.connectionStatus || !Array.isArray(users)) return;
        const devices = new Map();
        for (const user of users) {
          const info = user.public_data;
          if (user.uuid !== sdk.getMyUUID() && info?.id !== identity.id &&
              /^[a-f0-9]{32}$/.test(info?.id) && typeof info.name === "string") {
            devices.set(info.id, { id: info.id, name: info.name.slice(0, 40), uuid: user.uuid });
          }
        }
        setPeers([...devices.values()].sort((left, right) => left.name.localeCompare(right.name)));
      });
    }

    try {
      sdk = new SharexSDK({
        public_data: identity,
        ...(development ? { development: { package_name: plugin.package } } : {}),
      });
      Object.assign(current, { sdk, refreshDrops });
      sdk.init((action, data) => {
        if (!active) return;
        if (action === "open" || action === "reconnect") {
          setStatus("Opening storage");
          refreshPeers();
          if (!current.database) {
            current.database = sdk.createDBInstance("dropboard", (_action, result) => {
              if (!active) return;
              databaseReady = result === "success";
              setReady(databaseReady);
              setStatus(databaseReady ? "Connected" : "Storage unavailable");
              refreshDrops();
            });
          }
        } else if (action === "close") {
          databaseReady = false;
          reading = false;
          refreshPending = false;
          setReady(false);
          setPeers([]);
          setStatus("Reconnecting");
          if (current.cleanup) {
            const cleanup = current.cleanup;
            current.cleanup = null;
            setClearing(false);
            cleanup.finish(new Error("Connection lost. Cleanup may be incomplete."));
          }
          if (current.pending) {
            current.pending = false;
            setSending(false);
            setFeedback("Connection lost. Check Activity before retrying.");
          }
          if (current.openingImage) {
            current.openingImage = "";
            setOpeningImage("");
            setFeedback("Connection lost while opening image. Try again when connected.");
          }
        } else if (action === "error") {
          setStatus("Connection failed");
        } else if (action === "user_arrive" || action === "user_left") {
          refreshPeers();
        } else if (action === "msg_arrive" && data === "dropboard:refresh") {
          refreshDrops();
        }
      });
    } catch (error) {
      setStatus(error.message);
    }
    const poll = setInterval(() => {
      if (sdk?.connectionStatus && !document.hidden) {
        refreshPeers();
        refreshDrops();
      }
    }, 8000);
    return () => {
      active = false;
      clearInterval(poll);
      sdk?.disconnect();
      session.current = null;
    };
  }, [identityVersion]);

  function rename(name) {
    const current = session.current;
    if (!current || current.pending || current.openingImage || current.cleanup || !name.trim()) return;
    const identity = { ...current.identity, name: name.trim().slice(0, 40) };
    if (!writeLocal("device", identity)) {
      setFeedback("Browser storage blocked. Could not save device name.");
      return;
    }
    current.identity = identity;
    setDevice(identity);

    setReady(false);
    setStatus(development ? "Pair with ShareX" : "Connecting");
    setPeers([]);
    setIdentityVersion((version) => version + 1);
    setFeedback("Device name saved.");
  }

  function send({ kind, body, destination, image }, onSuccess) {
    const current = session.current;
    const broadcast = destination === everyone;
    const recipients = broadcast ? peers : peers.filter((peer) => peer.id === destination);
    if (!current?.sdk?.connectionStatus || !ready || current.pending || current.cleanup || !recipients.length) return;
    const toName = broadcast ? "Everyone" : recipients[0].name;
    const drop = {
      id: image?.id || makeId(), kind, body, createdAt: Date.now(),
      fromId: current.identity.id, fromName: current.identity.name,
      toId: destination, toName,
      ...(broadcast ? { toIds: recipients.map((peer) => peer.id) } : {}),
    };
    current.pending = true;
    setSending(true);
    setFeedback("");
    const stillSending = () => session.current === current && current.pending;
    const finish = (result) => {
      if (!stillSending()) return;
      current.pending = false;
      setSending(false);
      if (result.status !== "success") {
        if (drop.fileId) current.sdk.deleteFile(drop.fileId).catch(() => {});
        setFeedback("Could not save drop. Try again.");
        return;
      }
      current.refreshDrops();
      for (const recipient of recipients) {
        try {
          current.sdk.sendMsg(recipient.uuid, "dropboard:refresh");
        } catch {
          // The recipient will pick up the saved drop on its next refresh.
        }
      }
      setFeedback(broadcast ? `Drop sent to ${recipients.length} devices.` : `Drop sent to ${toName}.`);
      onSuccess();
    };
    const saveDrop = () => current.database.insert("drops", drop, { uuid: true }, finish);
    if (image) {
      current.sdk.createFile(image.file).then(({ id }) => {
        if (!stillSending()) {
          current.sdk.deleteFile(id).catch(() => {});
          return;
        }
        drop.fileId = id;
        saveDrop();
      }).catch(() => finish({ status: "fail" }));
    } else {
      saveDrop();
    }
  }

  function openImage(drop, onSuccess) {
    const current = session.current;
    if (!current?.sdk?.connectionStatus || !ready || current.openingImage || current.cleanup ||
        !/^[a-f0-9]{32}$/.test(drop.id)) return;
    current.openingImage = drop.id;
    setOpeningImage(drop.id);
    setFeedback("");
    const finish = (data, name = drop.body) => {
      if (session.current !== current || current.openingImage !== drop.id) return;
      current.openingImage = "";
      setOpeningImage("");
      if (validImageData(data)) onSuccess({ name, data });
      else setFeedback("Could not open this image.");
    };
    if (drop.fileId) {
      current.sdk.readFile(drop.fileId)
        .then(async ({ blob, metadata }) => {
          const { data } = await readImage(new File([blob], metadata.filename, { type: blob.type }));
          finish(data, metadata.filename);
        }).catch(() => finish(null));
    } else {
      current.sdk.readJSONFile(drop.id, (response) => {
        let data;
        try { data = JSON.parse(response.data)?.image; } catch { /* Invalid legacy image. */ }
        finish(data);
      });
    }
  }

  function clearHistory(finish) {
    const current = session.current;
    if (!current?.sdk?.connectionStatus || !ready || current.pending || current.openingImage || current.cleanup) {
      finish(new Error("Wait until Dropboard is connected and idle."));
      return;
    }
    current.cleanup = { finish, peers, running: false };
    setClearing(true);
    setFeedback("");
    current.refreshDrops();
  }

  function togglePin(id) {
    const next = pins.includes(id) ? pins.filter((pin) => pin !== id) : [...pins, id];
    if (!writeLocal("pins", next)) {
      setFeedback("Browser storage blocked. Could not save pin.");
      return;
    }
    setPins(next);
  }

  return { device, peers, ready, status, drops, pins, sending, openingImage, clearing, feedback, setFeedback, send, openImage, rename, togglePin, clearHistory };
}
