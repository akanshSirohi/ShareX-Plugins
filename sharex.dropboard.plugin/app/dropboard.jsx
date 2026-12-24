"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownLeft, ArrowUpRight, ChevronDown, Clipboard, Code2, Inbox, Laptop, Link2,
  Download, Image as ImageIcon, Pencil, Pin, Radio, Send, Type, X,
} from "lucide-react";
import { development, everyone, kinds, maxLength, useDropboard, webLink } from "./use-dropboard";
import { imageTypes, readImage } from "./image-drop";

const icons = { text: Type, link: Link2, code: Code2, image: ImageIcon };
const views = ["All", "Pinned"];
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function DropBody({ drop }) {
  if (drop.kind === "code") return <pre className="code">{drop.body}</pre>;
  const link = drop.kind === "link" && webLink(drop.body);
  if (link) return <p className="drop-body"><a href={link} target="_blank" rel="noreferrer">{drop.body}</a></p>;
  const parts = drop.body.split(/(\bhttps?:\/\/[^\s<>"`]+)/gi);
  return (
    <p className="drop-body">
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const value = part.replace(/[.,!?;:]+$/, "");
        const href = webLink(value);
        return href ? (
          <span key={index}><a href={href} target="_blank" rel="noreferrer">{value}</a>{part.slice(value.length)}</span>
        ) : part;
      })}
    </p>
  );
}

function ImageViewer({ image, close }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="image-viewer" aria-labelledby="image-title" onClose={close}>
      <div className="image-head">
        <h2 id="image-title">{image.name}</h2>
        <button type="button" className="icon-button" aria-label="Close image" autoFocus
          onClick={() => dialog.current.close()}><X size={20} aria-hidden="true" /></button>
      </div>
      <img src={image.data} alt={image.name} />
      <a className="send download-image" href={image.data} download={image.name}>
        <Download size={17} aria-hidden="true" />Download image
      </a>
    </dialog>
  );
}

function ClearHistoryDialog({ board, close }) {
  const dialog = useRef(null);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="clear-dialog" aria-labelledby="clear-title"
      onClose={close} onCancel={(event) => {
        if (board.clearing) event.preventDefault();
      }}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (confirmation !== "delete" || board.clearing) return;
        setError("");
        board.clearHistory((failure) => {
          if (failure) {
            setError(failure.message + " Try again when connected.");
          } else {
            board.setFeedback("Shared Dropboard history cleared.");
            dialog.current?.close();
          }
        });
      }}>
        <h2 id="clear-title">Clear history for everyone?</h2>
        <p>This permanently clears stored text, links, code, and images for every Dropboard device in this ShareX {development ? "development session" : "installation"}.</p>
        <label htmlFor="clear-confirmation">Type <strong>delete</strong> to confirm.</label>
        <input id="clear-confirmation" autoFocus value={confirmation} autoComplete="off"
          autoCapitalize="none" spellCheck={false} disabled={board.clearing}
          onChange={(event) => setConfirmation(event.target.value)} />
        {error && <p className="image-error" role="alert">{error}</p>}
        <div className="clear-actions">
          <button type="button" className="attach-image" disabled={board.clearing}
            onClick={() => dialog.current.close()}>Cancel</button>
          <button type="submit" className="send"
            disabled={confirmation !== "delete" || !board.ready || board.clearing}>
            {board.clearing ? "Clearing history…" : "Delete shared history"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function Dropboard() {
  const board = useDropboard();
  const [view, setView] = useState("All");
  const [kind, setKind] = useState("text");
  const [body, setBody] = useState("");
  const [destination, setDestination] = useState("");
  const [name, setName] = useState(null);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [preparingImage, setPreparingImage] = useState(false);
  const [viewingImage, setViewingImage] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInput = useRef(null);
  const imageButton = useRef(null);
  const recipient = board.peers.find((peer) => peer.id === destination);
  const selected = destination === everyone && board.peers.length ? everyone : recipient?.id || "";
  const pinned = board.drops.filter((drop) => board.pins.includes(drop.id));
  const lists = { All: board.drops, Pinned: pinned };

  function submit(event) {
    event.preventDefault();
    const value = body.trim();
    if ((!image && !value) || !selected || preparingImage) return;
    const dropKind = kind === "code" ? "code" : /^https?:\/\/\S+$/i.test(value) && webLink(value) ? "link" : "text";
    board.send({
      kind: image ? "image" : dropKind,
      body: image?.name ?? (kind === "code" ? body : value),
      destination: selected,
      image,
    }, () => {
      if (image) setImage(null);
      else setBody("");
      setView("All");
    });
  }

  async function attachImage(file) {
    if (!file || preparingImage || board.sending) return;
    setPreparingImage(true);
    setImageError("");
    try {
      setImage(await readImage(file));
    } catch (error) {
      setImageError(error.message);
    } finally {
      setPreparingImage(false);
    }
  }

  function pasteImage(event) {
    const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
    if (!file) return;
    event.preventDefault();
    attachImage(file);
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      board.setFeedback("Copied to clipboard.");
    } catch {
      const field = document.createElement("textarea");
      field.value = value;
      field.className = "clipboard-fallback";
      const focused = document.activeElement;
      document.body.append(field);
      field.select();
      try {
        board.setFeedback(document.execCommand("copy") ? "Copied to clipboard." : "Select and copy the drop manually.");
      } catch {
        board.setFeedback("Select and copy the drop manually.");
      } finally {
        field.remove();
        focused?.focus();
      }
    }
  }

  return (
    <div className="shell">
      <aside className="rail" aria-label="Devices">
        <div className="brand">
          <span className="brand-icon"><Inbox size={23} aria-hidden="true" /></span>
          <div><strong>Dropboard</strong><span>SHAREX PLUGIN</span></div>
        </div>
        <section className="devices">
          <h2>This device</h2>
          {name === null ? (
            <div className="device-row current">
              <Laptop size={19} aria-hidden="true" />
              <span>{board.device?.name || "Loading…"}</span>
              {board.device && (
                <button type="button" className="icon-button" aria-label="Rename this device"
                  aria-disabled={board.sending || !!board.openingImage} onClick={() => {
                    if (!board.sending && !board.openingImage) setName(board.device.name);
                  }}>
                  <Pencil size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <form className="rename" onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              board.rename(name);
              setName(null);
            }}>
              <label htmlFor="device-name">Device name</label>
              <input id="device-name" autoFocus value={name} maxLength={40} required onChange={(event) => setName(event.target.value)} />
              <button type="submit" disabled={board.sending}>Save</button>
              <button type="button" className="icon-button" aria-label="Cancel rename" onClick={() => setName(null)}>
                <X size={16} aria-hidden="true" />
              </button>
            </form>
          )}
          <details className="peer-panel">
            <summary>
              <span>Other devices</span><span>{board.peers.length}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            {board.peers.length ? (
              <ul className="peer-list">
                {board.peers.map((peer) => (
                  <li key={peer.id}>
                    <button type="button" className="device-row" aria-pressed={destination === peer.id}
                      onClick={(event) => {
                        setDestination(peer.id);
                        event.currentTarget.closest("details").open = false;
                        (document.getElementById("drop-body") || imageButton.current)?.focus();
                      }}>
                      <Laptop size={18} aria-hidden="true" />
                      <span>{peer.name}</span><span className="signal" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="rail-hint">Open Dropboard on another device connected to this ShareX host.</p>}
          </details>
        </section>
        <div className="rail-footer">
          <Radio size={17} aria-hidden="true" />
          <span>{development ? "Development session" : "ShareX local session"}</span>
        </div>
      </aside>
      <main className="workspace">
        <div className="content">
          <header className="page-header">
            <h1>Dropboard</h1>
            <div className="connection" role="status">
              <span className={board.ready ? "signal" : "signal offline"} aria-hidden="true" />
              {board.status}
            </div>
          </header>
          <div className="dashboard">
            <div className="compose-pane">
              <form className="composer" onSubmit={submit} onPaste={pasteImage}>
                <div className="composer-top">
                  <h2>New drop</h2>
                  <div className="kinds" role="group" aria-label="Drop type">
                    {["text", "code"].map((value) => {
                      const Icon = icons[value];
                      return <button type="button" key={value} aria-pressed={kind === value}
                        disabled={board.sending || !!image} onClick={() => setKind(value)}>
                        <Icon size={16} aria-hidden="true" />{kinds[value]}
                      </button>;
                    })}
                  </div>
                </div>
                {image ? (
                  <div className="image-draft">
                    <img src={image.data} alt="Image preview" />
                    <div className="image-head">
                      <span>{image.name}</span>
                      <button type="button" className="icon-button" aria-label="Remove image"
                        disabled={board.sending || preparingImage} onClick={() => {
                          setImage(null);
                          setImageError("");
                          imageButton.current.focus();
                        }}><X size={17} aria-hidden="true" /></button>
                    </div>
                  </div>
                ) : (
                  <>
                    <label className="visually-hidden" htmlFor="drop-body">{kinds[kind]} to send</label>
                    <textarea id="drop-body" className={kind === "code" ? "code" : undefined}
                      placeholder={kind === "code" ? "Paste a code snippet…" : "Type a message or paste a link or image…"}
                      spellCheck={kind === "text"} maxLength={maxLength} rows={4} value={body}
                      disabled={board.sending} onChange={(event) => setBody(event.target.value)} />
                  </>
                )}
                <input type="file" accept={imageTypes} ref={fileInput} hidden onChange={(event) => {
                  attachImage(event.target.files[0]);
                  event.target.value = "";
                }} />
                <button type="button" className="attach-image" ref={imageButton}
                  disabled={board.sending || preparingImage} onClick={() => fileInput.current.click()}>
                  <ImageIcon size={17} aria-hidden="true" />
                  {preparingImage ? "Preparing image…" : image ? "Replace image" : "Add image"}
                </button>
                {imageError && <p className="image-error" role="alert">{imageError}</p>}
                <div className="composer-bottom">
                  <div className="recipient">
                    <label htmlFor="drop-recipient">To</label>
                    <select id="drop-recipient" value={selected} onChange={(event) => setDestination(event.target.value)}
                      disabled={!board.peers.length || board.sending}>
                      <option value="">{board.peers.length ? "Select a device" : "No other devices online"}</option>
                      <option value={everyone} disabled={!board.peers.length}>Everyone ({board.peers.length})</option>
                      {board.peers.map((peer) => <option key={peer.id} value={peer.id}>{peer.name}</option>)}
                    </select>
                  </div>
                  <button className="send" type="submit"
                    disabled={!board.ready || !selected || (!image && !body.trim()) || board.sending || preparingImage}>
                    <Send size={17} aria-hidden="true" />{board.sending ? "Sending…" : "Send drop"}
                  </button>
                </div>
              </form>
              <div className="feedback" role="status">
                {board.feedback || (development && !board.ready ? "Use the ShareX bubble to pair this browser." : "")}
              </div>
            </div>
            <section className="activity" aria-label="Drop history">
              <div className="activity-bar">
                <h2>Activity</h2>
                <div className="views" role="group" aria-label="Filter activity">
                  {views.map((value) => <button key={value} type="button"
                    aria-pressed={view === value} onClick={() => setView(value)}>{value}
                    <span>{lists[value].length}</span>
                  </button>)}
                </div>
              </div>
              <button type="button" className="clear-history" disabled={!board.ready ||
                board.sending || !!board.openingImage || board.clearing}
                onClick={() => setConfirmClear(true)}>Clear shared history</button>
              {lists[view].length ? (
                <ol className="drops">
                  {lists[view].map((drop) => {
                    const Kind = icons[drop.kind];
                    const received = drop.fromId !== board.device?.id;
                    const Direction = received ? ArrowDownLeft : ArrowUpRight;
                    const isPinned = board.pins.includes(drop.id);
                    return (
                      <li className="drop" key={drop.id}>
                        <div className="kind-icon"><Kind size={19} aria-hidden="true" /></div>
                        <div className="drop-main">
                          <div className="drop-meta">
                            <strong>{kinds[drop.kind]}</strong>
                            <span><Direction size={15} aria-hidden="true" />{received ? "From " + drop.fromName : "To " + drop.toName}</span>
                            {received && drop.toId === everyone && <span>To Everyone</span>}
                            <time>{dateFormat.format(drop.createdAt)}</time>
                          </div>
                          {drop.kind === "image" ? (
                            <button type="button" className="open-image"
                              disabled={!board.ready || !!board.openingImage}
                              onClick={() => board.openImage(drop, setViewingImage)}>
                              <ImageIcon size={17} aria-hidden="true" />
                              <span>{board.openingImage === drop.id ? "Opening image…" : drop.body}</span>
                            </button>
                          ) : <DropBody drop={drop} />}
                        </div>
                        <div className="drop-actions">
                          {drop.kind !== "image" && <button type="button" className="icon-button" aria-label="Copy drop" onClick={() => copy(drop.body)}>
                            <Clipboard size={17} aria-hidden="true" />
                          </button>}
                          <button type="button" className="icon-button" aria-label="Pin drop" aria-pressed={isPinned}
                            onClick={() => board.togglePin(drop.id)}><Pin size={17} aria-hidden="true" /></button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="empty" key={view}>
                  <div className="empty-mark">
                    {view === "All" ? <Inbox size={32} aria-hidden="true" /> : <Pin size={29} aria-hidden="true" />}
                  </div>
                  <h3>{view === "All" ? "No drops yet" : "No pinned drops"}</h3>
                  <p>{view === "All" ? "Drops you send and receive appear here." : "Pin a drop to keep it handy on this browser."}</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
      {viewingImage && <ImageViewer image={viewingImage} close={() => setViewingImage(null)} />}
      {confirmClear && <ClearHistoryDialog board={board} close={() => setConfirmClear(false)} />}
    </div>
  );
}
