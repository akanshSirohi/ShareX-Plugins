'use client';

import dynamic from 'next/dynamic';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, FileText, FolderOpen, HardDrive, LayoutGrid, Maximize, Minimize, Pencil, Presentation, Search, Sheet, Workflow, Plus, Save, Wifi, WifiOff, Trash2, Users, X } from 'lucide-react';
import FadeContent from './components/FadeContent';
import OfficeArtwork, { Tile } from './components/OfficeArtwork';
import { download, libraryRequest } from './library';
import { fileMenuSaveOptions } from './editors/file-menu-save';

const packageName = 'sharex.office.plugin';
const formats = {
  docx: { name: 'Documents', action: 'Document', tone: 'blue', icon: FileText, Editor: dynamic(() => import('./editors/document'), { ssr: false }) },
  xlsx: { name: 'Spreadsheets', action: 'Spreadsheet', tone: 'green', icon: Sheet, Editor: dynamic(() => import('./editors/spreadsheet'), { ssr: false }) },
  pptx: { name: 'Presentations', action: 'Presentation', tone: 'orange', icon: Presentation, Editor: dynamic(() => import('./editors/presentation'), { ssr: false }) },
  vsdx: { name: 'Diagrams', action: 'Diagram', tone: 'violet', icon: Workflow, Editor: dynamic(() => import('./editors/diagram'), { ssr: false }) }
};
const extension = name => name.split('.').pop().toLowerCase();
const newId = () => globalThis.crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
const editedName = (name, type) => (name.trim().replace(/\.[^.]+$/, '') || 'Untitled') + '.' + type;
const message = error => error?.message || 'Something went wrong. Try again.';
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const motionQuery = '(prefers-reduced-motion: reduce)';
const installedPath = '/SharexApp/' + packageName.replaceAll('.', '-');
const routeOf = type => {
  const base = location.pathname.startsWith(installedPath + '/') ? installedPath : '';
  return type ? base + '/' + type : base + '/';
};
const draftOf = type => ({
  id: newId(), name: 'Untitled ' + formats[type].action.toLowerCase() + '.' + type, type
});

function EditorLoading({ format, file, error, onHome }) {
  const config = formats[format];

  return <div className="office-loading">
    <button type="button" className="button loading-home" onClick={onHome}><ArrowLeft aria-hidden="true" /> Workspace</button>
    <div className="loading-content" role={error ? 'alert' : 'status'}>
      <div className="loading-art" aria-hidden="true">
        <span className="loading-orbit" />
        <span className={'loading-paper ' + config.tone}>
          <FileIcon type={format} />
          <span /><span /><span />
        </span>
      </div>
      <p className="loading-brand">ShareX Office</p>
      <h1>{error ? 'Unable to open file' : 'Opening ' + config.action.toLowerCase()}</h1>
      <p className="loading-file">{error || file}</p>
      {!error && <div className="loading-progress" aria-hidden="true"><span /></div>}
    </div>
  </div>;
}

function FileIcon({ type }) {
  const { tone, icon: Icon } = formats[type];
  return <Tile tone={tone}><Icon aria-hidden="true" /></Tile>;
}

export default function Office({ initialFormat = null }) {
  const sdk = useRef(null);
  const [socketEvents] = useState(() => new EventTarget());
  const input = useRef(null);
  const editor = useRef(null);
  const revision = useRef(0);
  const shareDialog = useRef(null);
  const workspace = useRef(null);
  const renameDialog = useRef(null);
  const fileDialog = useRef(null);
  const [fileAction, setFileAction] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [draft, setDraft] = useState(() => initialFormat ? draftOf(initialFormat) : null);
  const [title, setTitle] = useState(() => draft?.name ?? '');
  const navigation = useRef(null);
  const openedFiles = useRef(new Map());
  const saveTargets = useRef(new Map());
  const [files, setFiles] = useState([]);
  const [hostFiles, setHostFiles] = useState([]);
  const [section, setSection] = useState('recent');
  const [search, setSearch] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [editorReady, setEditorReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [collab, setCollab] = useState(null);
  const [room, setRoom] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [server, setServer] = useState('');
  const [intent, setIntent] = useState('create');
  const [transport, setTransport] = useState('browser');
  const [sessionState, setSessionState] = useState(null);
  const [inviteReady, setInviteReady] = useState(false);
  const roomLink = useRef(null);

  useEffect(() => {
    let active = true;
    const media = matchMedia(motionQuery);
    const updateMotion = () => setReducedMotion(media.matches);
    updateMotion();
    media.addEventListener('change', updateMotion);
    libraryRequest('readonly', store => store.getAll()).then(list => {
      if (active) setFiles(list);
    }).catch(error => { if (active) setError(message(error)); });
    let connection;
    if (process.env.NODE_ENV === 'development' || location.pathname.includes('/SharexApp/')) {
      import('sharex-sdk').then(({ default: SharexSDK }) => {
        if (!active) return;
        connection = new SharexSDK(process.env.NODE_ENV === 'development' ? { development: { package_name: packageName } } : {});
        sdk.current = connection;
        connection.init((action, data) => {
          if (!active) return;
          if (['open', 'reconnect'].includes(action)) setConnected(true);
          if (['close', 'error'].includes(action)) setConnected(false);
          socketEvents.dispatchEvent(new CustomEvent('socket', { detail: [action, data] }));
        });
      }).catch(error => { if (active) setError(message(error)); });
    }
    return () => {
      active = false;
      media.removeEventListener('change', updateMotion);
      connection?.disconnect();
      sdk.current = null;
    };
  }, [socketEvents]);

  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function run(label, task) {
    setBusy(label);
    setError('');
    setNotice('');
    try { await task(); }
    catch (error) { setError(message(error)); }
    finally { setBusy(''); }
  }

  async function loadHostFiles() {
    setSection('host');
    if (!connected) { setHostFiles([]); return; }
    await run('Loading ShareX files…', async () => setHostFiles((await sdk.current.listFiles()).filter(file => formats[extension(file.filename)])));
  }

  function showFile(file) {
    setEditorReady(false);
    setDraft(file);
    setTitle(file?.name ?? '');
    setError('');
    setNotice('');
    setDirty(false);
    setCollab(null);
  }

  function navigate(file) {
    const current = navigation.current;
    const entry = { index: (current?.index ?? 0) + 1, id: file?.id ?? null, fromHome: Boolean(file && !draft) };
    if (file) openedFiles.current.set(file.id, file);
    history.pushState({ sharexOffice: entry }, '', routeOf(file?.type));
    navigation.current = entry;
    showFile(file);
  }

  const restoreEntry = useEffectEvent(event => {
    const current = navigation.current;
    const next = event.state?.sharexOffice;
    if (next && next.index === current?.index && next.id === current?.id) return;
    if (dirty && !window.confirm('Leave without saving your changes?')) {
      if (next && current && next.index !== current.index) history.go(current.index - next.index);
      else history.pushState({ sharexOffice: current }, '', routeOf(draft.type));
      return;
    }
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    const type = location.pathname.split('/').filter(Boolean).at(-1);
    const file = Object.hasOwn(formats, type) ? openedFiles.current.get(next?.id) ?? draftOf(type) : null;
    const entry = { index: next?.index ?? 0, id: file?.id ?? null, fromHome: next?.fromHome ?? false };
    if (file) openedFiles.current.set(file.id, file);
    if (entry.id !== next?.id) history.replaceState({ ...history.state, sharexOffice: entry }, '');
    navigation.current = entry;
    showFile(file);
  });

  const beginNavigation = useEffectEvent(() => {
    const previous = history.state?.sharexOffice;
    const entry = { index: previous?.index ?? 0, id: draft?.id ?? null, fromHome: previous?.fromHome ?? false };
    if (draft) openedFiles.current.set(draft.id, draft);
    history.replaceState({ ...history.state, sharexOffice: entry }, '');
    navigation.current = entry;
  });

  useEffect(() => {
    beginNavigation();
    const onPop = event => restoreEntry(event);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  async function openFile(file) {
    const type = extension(file.name);
    if (!formats[type]) { setError('Choose a .docx, .xlsx, .pptx, or .vsdx file.'); return; }
    await run('Opening file…', async () => navigate({ id: newId(), name: file.name, type, blob: file }));
  }

  function create(type) {
    navigate(draftOf(type));
  }

  function goHome() {
    if (!draft) return;
    if (navigation.current?.fromHome) {
      history.back();
      return;
    }
    if (dirty && !window.confirm('Leave without saving your changes?')) return;
    if (document.fullscreenElement === document.documentElement) void document.exitFullscreen().catch(() => {});
    navigate(null);
  }

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === document.documentElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  async function toggleFullscreen() {
    try {
      if (fullscreen) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      workspace.current?.hidePopover();
    } catch (error) { setError(message(error)); }
  }

  async function storeFile(target, blob, name, asCopy, keepOriginal = false, savedRevision = revision.current) {
    const targets = saveTargets.current.get(draft.id) ?? { local: draft.id, host: draft.hostFile };
    let notice;
    if (target === 'host') {
      const connection = sdk.current;
      if (!connection?.getConnectionStatus()) throw new Error('Connect to a ShareX host before saving.');
      const previous = asCopy || keepOriginal ? null : targets.host;
      const saved = await connection.createFile(blob, { filename: name, expiresAt: previous?.expiresAt });
      setHostFiles(files => [saved, ...files]);
      notice = 'Saved to ShareX.';
      if (previous) {
        try {
          await connection.deleteFile(previous.id);
          setHostFiles(files => files.filter(file => file.id !== previous.id));
        } catch {
          notice = 'Saved to ShareX. The previous copy could not be removed.';
        }
      }
      if (!keepOriginal) targets.host = saved;
    } else {
      const id = asCopy ? newId() : targets.local;
      const file = { id, type: draft.type, name, blob, modified: Date.now() };
      await libraryRequest('readwrite', store => store.put(file));
      setFiles(previous => [file, ...previous.filter(item => item.id !== id)]);
      targets.local = id;
      notice = 'Saved on this device.';
    }
    if (!keepOriginal) {
      saveTargets.current.set(draft.id, targets);
      openedFiles.current.set(draft.id, { ...draft, name, blob, hostFile: targets.host });
      if (navigation.current?.id === draft.id && revision.current === savedRevision) {
        editor.current?.markClean?.();
        setDirty(false);
      }
    }
    setNotice(notice);
  }

  async function save(target, copyName) {
    await run('Saving…', async () => {
      const savedRevision = revision.current;
      const output = await editor.current?.getFile();
      if (!output) throw new Error('The editor is still opening this file.');
      const blob = output instanceof Blob ? output : new Blob([output]);
      const name = copyName
        ? (copyName.toLowerCase().endsWith('.' + draft.type) ? copyName : copyName + '.' + draft.type)
        : editedName(title, draft.type);
      if (target === 'download') {
        download(blob, name);
        setNotice('Copy downloaded.');
        return;
      }
      await storeFile(target, blob, name, Boolean(copyName), false, savedRevision);
      if (copyName && navigation.current?.id === draft.id) setTitle(name);
    });
  }

  async function saveFromEditor(bytes, meta) {
    if (busy) throw new Error('A save is already in progress.');
    if (!sdk.current?.getConnectionStatus()) throw new Error('Connect to a ShareX host before saving.');
    setError('');
    setNotice('');
    setBusy('Saving to ShareX…');
    try {
      if (extension(meta.fileName) !== draft.type) {
        throw new Error('Save in the open file’s format. Use Export for a different format.');
      }
      let name = meta.fileName;
      const asCopy = meta.reason === 'saveAs';
      if (asCopy && !meta.isAutomatic && !meta.keepOriginal && name === editedName(title, draft.type)) {
        const entered = window.prompt('Save As to ShareX', name);
        if (!entered?.trim()) throw new Error('Save canceled.');
        const value = entered.trim();
        name = value.toLowerCase().endsWith('.' + draft.type) ? value : value + '.' + draft.type;
      }
      await storeFile('host', new Blob([bytes], { type: meta.mimeType }), name, asCopy, meta.keepOriginal);
      if (!meta.keepOriginal && navigation.current?.id === draft.id) setTitle(name);
      return { fileName: name, keepOriginal: meta.keepOriginal };
    } finally {
      setBusy('');
    }
  }

  function chooseFileAction(file, action) {
    setFileAction({ file, action, onHost: section === 'host' });
    fileDialog.current.showModal();
  }

  function manageFile(event) {
    event.preventDefault();
    if (busy || !fileAction) return;
    const { file, action, onHost } = fileAction;
    const currentName = file.name || file.filename;
    const type = extension(currentName);
    const stem = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (action === 'rename' && !stem) return;
    const name = stem + '.' + type;
    fileDialog.current.close();
    if (action === 'rename' && name === currentName) return;
    void run(action === 'rename' ? 'Renaming file…' : 'Deleting file…', async () => {
      if (onHost) {
        const connection = sdk.current;
        if (!connection?.getConnectionStatus()) throw new Error('Reconnect to ShareX and try again.');
        if (action === 'rename') {
          const { blob, metadata } = await connection.readFile(file.id);
          const replacement = await connection.createFile(blob, { filename: name, expiresAt: metadata.expiresAt });
          setHostFiles(previous => [replacement, ...previous.filter(item => item.id !== replacement.id)]);
          try { await connection.deleteFile(file.id); }
          catch { throw new Error('The renamed copy was saved. ShareX could not remove the original.'); }
        } else {
          await connection.deleteFile(file.id);
        }
        setHostFiles(previous => previous.filter(item => item.id !== file.id));
      } else if (action === 'rename') {
        let updated;
        await libraryRequest('readwrite', store => {
          const request = store.get(file.id);
          request.addEventListener('success', () => {
            if (request.result) {
              updated = { ...request.result, name };
              store.put(updated);
            }
          });
          return request;
        });
        if (!updated) throw new Error('This file is no longer saved on this device.');
        if (openedFiles.current.has(file.id)) openedFiles.current.set(file.id, updated);
        setFiles(previous => previous.map(item => item.id === file.id ? updated : item));
      } else {
        await libraryRequest('readwrite', store => store.delete(file.id));
        openedFiles.current.delete(file.id);
        setFiles(previous => previous.filter(item => item.id !== file.id));
      }
      setNotice(action === 'rename' ? 'File renamed.' : 'File deleted.');
    });
  }

  function openCollaboration() {
    const config = collab || (roomLink.current?.type === draft.type ? roomLink.current : null);
    setRoom(config?.roomKey || config?.roomId || '');
    setTransport(config?.transport || (connected ? 'sharex' : 'browser'));
    setDisplayName(config?.user?.name || '');
    setServer(config?.serverUrl || '');
    setIntent(config ? 'join' : 'create');
    shareDialog.current.showModal();
  }

  async function startCollaboration(event) {
    event.preventDefault();
    setError('');
    const roomId = room.trim();
    const serverUrl = server.trim();
    if (!displayName.trim()) return;
    if (transport !== 'sharex' && !/^[A-Za-z0-9_-]{1,100}$/.test(roomId)) {
      setError('Use letters, numbers, hyphens, or underscores in the room name.');
      return;
    }
    if (transport === 'server') {
      try {
        const url = new URL(serverUrl);
        if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password || url.hash) throw new Error();
        if (location.protocol === 'https:' && url.protocol !== 'wss:') throw new Error();
      } catch {
        setError('Use a WebSocket server URL. HTTPS pages require wss://.');
        return;
      }
    }
    const config = { roomId, transport, user: { name: displayName.trim() }, intent };
    if (transport === 'server') config.serverUrl = serverUrl;
    if (transport === 'sharex') {
      if (!connected || !sdk.current) { setError('Connect to the ShareX host first.'); return; }
      const key = intent === 'create' ? [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('') : roomId;
      if (!/^[0-9a-f]{32}$/.test(key)) { setError('Enter the 32-character room code from your invitation.'); return; }
      try {
        const { sharexProvider } = await import('./sharex-transport');
        config.roomId = 'office-' + draft.type;
        config.roomKey = key;
        config.provider = sharexProvider({ sdk: sdk.current, events: socketEvents, roomKey: key, type: draft.type });
      } catch (reason) { setError(message(reason)); return; }
    }
    setInviteReady(false);
    setSessionState(null);
    setCollab(config);
    roomLink.current = null;
    shareDialog.current?.close();
  }

  useEffect(() => {
    if (!collab) return;
    const timer = setTimeout(() => setInviteReady(true), draft?.type === 'docx' && collab.intent === 'create' ? 3500 : 0);
    return () => clearTimeout(timer);
  }, [collab, draft]);

  async function copyInvite() {
    const url = new URL(routeOf(), location.href);
    url.hash = new URLSearchParams({ room: collab.roomKey || collab.roomId, kind: draft.type, via: collab.transport, ...(collab.serverUrl ? { server: collab.serverUrl } : {}) }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      setNotice('Invitation copied. Send it together with the original file.');
    } catch {
      setNotice('Copy this invitation URL from the address field.');
      setRoom(url.href);
      shareDialog.current.showModal();
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get('room') && formats[params.get('kind')]) {
      roomLink.current = { roomId: params.get('room'), type: params.get('kind'), transport: ['sharex', 'browser', 'server'].includes(params.get('via')) ? params.get('via') : 'browser', serverUrl: params.get('server') };
      setNotice('Open the original file and choose Collaborate to join the invitation.');
    }
  }, []);

  const saveAction = useRef(null);
  const nativeSaveAction = useRef(null);
  useEffect(() => { saveAction.current = save; nativeSaveAction.current = saveFromEditor; });
  const nativeStorage = useMemo(() => ({ label: 'ShareX', save: (bytes, meta) => nativeSaveAction.current(bytes, meta) }), []);
  const customization = useMemo(() => fileMenuSaveOptions({
    connected, ready: editorReady, busy, format: draft?.type, onSave: (target, name) => saveAction.current(target, name)
  }), [connected, editorReady, busy, draft?.type]);

  const activeFormat = draft && formats[draft.type];
  const Editor = activeFormat?.Editor;
  const ribbonAddIns = [{
    id: 'sharex-workspace', label: 'ShareX Menu', groups: [
      { label: '', commands: [
        { id: 'save-local', label: 'Save locally', icon: 'save', disabled: !editorReady || !!busy, run: () => save('local') },
        { id: 'download', label: 'Download', icon: 'copy', disabled: !editorReady || !!busy, run: () => save('download') },
        { id: 'save-sharex', label: 'Save to ShareX', icon: 'upload', disabled: !editorReady || !connected || !!busy, run: () => save('host') },
        { id: 'rename', label: 'Rename', icon: 'pencil', disabled: !!busy, run: () => renameDialog.current?.showModal() },
        { id: 'collaborate', label: collab ? 'Session' : 'Collaborate', icon: 'share', run: openCollaboration },
        { id: 'fullscreen', label: fullscreen ? 'Exit fullscreen' : 'Enter fullscreen', icon: 'fullscreen', run: toggleFullscreen },
        { id: 'workspace-home', label: 'Workspace home', icon: 'folder', disabled: !!busy, run: goHome }
      ] }
    ]
  }];
  const recent = section === 'host' ? (connected ? hostFiles : []) : files;
  const query = search.trim().toLowerCase();
  const visible = recent.filter(file => (file.name || file.filename).toLowerCase().includes(query))
    .sort((a, b) => (b.modified || b.createdAt || 0) - (a.modified || a.createdAt || 0));

  return <>
    <input ref={input} hidden type="file" accept=".docx,.xlsx,.pptx,.vsdx" onChange={event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) void openFile(file);
    }} />
    {!draft && <header className="topbar">
      <div className="bar-inner">
        <button className="brand" onClick={goHome} disabled={!!busy} aria-label="ShareX Office home">
          <span className="brand-icon"><LayoutGrid aria-hidden="true" /></span><span>ShareX <b>Office</b></span>
        </button>
        <span className={connected ? 'connection connected' : 'connection'} role="status">
          {connected ? <Wifi aria-hidden="true" /> : <WifiOff aria-hidden="true" />}
          {connected ? 'ShareX connected' : 'Device workspace'}
        </span>
      </div>
    </header>}
    {draft ? <main className="editor-page">
      {draft.type === 'pptx' && editorReady && <><div className="mobile-workspace"><button className="workspace-button" popoverTarget="office-workspace" aria-label="ShareX Menu">
        <LayoutGrid aria-hidden="true" /><span>ShareX Menu</span>
      </button></div>
      <div id="office-workspace" className="workspace-panel" popover="auto" ref={workspace} aria-label="Workspace controls" role="region">
        <div className="workspace-header"><strong>ShareX Menu</strong><button className="button icon-button" type="button" popoverTarget="office-workspace" popoverTargetAction="hide" aria-label="Close workspace"><X /></button></div>
        <div className="editor-name"><FileIcon type={draft.type} /><input value={title} onChange={event => { setTitle(event.target.value); revision.current++; setDirty(true); }} aria-label="File name" maxLength={120} /></div>
        <div className="editor-actions">
          <button className="button primary" disabled={!editorReady || !!busy} onClick={() => save('local')}><Save /> Save locally</button>
          <button className="button subtle" disabled={!editorReady || !!busy} onClick={() => save('download')}><ArrowDownToLine /> Download</button>
          {connected && <button className="button subtle" disabled={!editorReady || !!busy} onClick={() => save('host')}><HardDrive /> Save to ShareX</button>}
          <button className="button subtle" onClick={() => { workspace.current?.hidePopover(); openCollaboration(); }}><Users /> {collab ? 'Session' : 'Collaborate'}</button>
          <button className="button subtle" onClick={toggleFullscreen}>{fullscreen ? <Minimize /> : <Maximize />} {fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}</button>
          <button className="button subtle" onClick={goHome} disabled={!!busy}><ArrowLeft /> Home</button>
        </div>
      </div></>}
      {(editorReady && (busy || notice || error)) && <div className={'editor-feedback ' + (error ? 'failure' : '')} role={error ? 'alert' : 'status'}>{error || busy || notice}</div>}
      <section className="editor-surface" aria-label={activeFormat.action + ' editor'}>
        <div className="editor-content" inert={!editorReady} aria-busy={!editorReady && !error}>
        <Editor key={draft.id} file={draft} title={title} api={editor} onReady={setEditorReady} collaboration={collab} ribbonAddIns={ribbonAddIns} customization={customization} storage={draft.type === 'vsdx' ? undefined : nativeStorage} onDirty={value => { if (value) { revision.current++; setDirty(true); } }} onCollaboration={setSessionState} onError={reason => setError(message(reason))} />
        </div>
        {!editorReady && <EditorLoading format={draft.type} file={title} error={error} onHome={goHome} />}
      </section>
      <dialog ref={renameDialog} className="session-dialog">
        <form onSubmit={event => { event.preventDefault(); const value = new FormData(event.currentTarget).get('name'); setTitle(editedName(String(value), draft.type)); revision.current++; setDirty(true); renameDialog.current.close(); }}>
          <div className="dialog-heading"><h2>Rename file</h2><button type="button" className="button icon-button" aria-label="Cancel rename" onClick={() => renameDialog.current.close()}><X /></button></div>
          <label>File name<input key={title} name="name" defaultValue={title} maxLength={120} required /></label>
          <div className="dialog-actions"><button type="submit" className="button primary">Rename</button></div>
        </form>
      </dialog>
      <dialog ref={shareDialog} className="session-dialog" onClose={() => setError('')}>
        <form onSubmit={startCollaboration}>
          <div className="dialog-heading"><h2>Collaborate</h2><button type="button" className="button icon-button" aria-label="Close" onClick={() => shareDialog.current.close()}><X /></button></div>
          {collab ? <>
            <p><strong>{collab.transport === 'browser' ? 'This browser' : 'Multiple devices'}</strong> · {sessionState?.people?.length ? sessionState.people.length + ' in session' : (sessionState?.status || 'Connecting')}</p>
            <div className="dialog-actions">
              <button type="button" className="button subtle" onClick={() => { setCollab(null); shareDialog.current.close(); }}>Leave session</button>
              <button type="button" className="button primary" disabled={!inviteReady} onClick={copyInvite}>{inviteReady ? 'Copy invitation' : 'Preparing invitation…'}</button>
            </div>
            {notice && <p role="status">{notice}</p>}
            {room.startsWith('http') && <input readOnly value={room} aria-label="Invitation URL" onFocus={event => event.target.select()} />}
          </> : <>
            <label>Session<select value={intent} onChange={event => setIntent(event.target.value)}><option value="create">Start a session</option><option value="join">Join an existing session</option></select></label>
            <label>Your name<input required maxLength={60} value={displayName} onChange={event => setDisplayName(event.target.value)} autoComplete="name" /></label>
            <label>Connection<select value={transport} onChange={event => setTransport(event.target.value)}><option value="sharex">Same ShareX host</option><option value="browser">Tabs in this browser</option><option value="server">Yjs WebSocket server</option></select></label>
            {!(transport === 'sharex' && intent === 'create') && <label>{transport === 'sharex' ? 'Room code' : 'Room name'}<input required maxLength={100} value={room} onChange={event => setRoom(event.target.value)} /></label>}
            {transport === 'server' && <label>WebSocket server<input required placeholder="wss://your-server.example" value={server} onChange={event => setServer(event.target.value)} /></label>}
            <p>Everyone should open the same original file. Save the edited file before the last person leaves.</p>
            {error && <p className="failure" role="alert">{error}</p>}
            <div className="dialog-actions"><button className="button primary" type="submit">{intent === 'join' ? 'Join session' : 'Start session'}</button></div>
          </>}
        </form>
      </dialog>
    </main> : <main className="home">
      <section className="hero" aria-labelledby="home-title">
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="hero-label">YOUR FILE WORKSPACE</span>
            <h1 id="home-title">ShareX <em>Office.</em></h1>
            <p>Open, edit, and share documents, spreadsheets, presentations, and diagrams.</p>
            <button className="button hero-button" disabled={!!busy} onClick={() => input.current.click()}><FolderOpen /> Open a file <ArrowRight /></button>
          </div>
          {reducedMotion ? <OfficeArtwork /> : <FadeContent className="art-animation" trigger="mount" duration={0.72} initialOpacity={0.35}><OfficeArtwork /></FadeContent>}
        </div>
      </section>
      <div className="home-body">
        <section className="start-section" aria-labelledby="create-title">
          <div className="section-heading"><div><h2 id="create-title">Create new</h2><p>Start with a blank file.</p></div></div>
          <div className="app-list">
            {Object.entries(formats).map(([type, config]) => <button className="app-choice" disabled={!!busy} key={type} onClick={() => create(type)}>
              <FileIcon type={type} />
              <span className="app-caption"><strong>{config.name}</strong><span>.{type}</span></span>
              <Plus className="choice-add" aria-hidden="true" />
            </button>)}
          </div>
        </section>
        <dialog ref={fileDialog} className="session-dialog" aria-labelledby="file-action-title">
          {fileAction && <form key={fileAction.action + fileAction.file.id} onSubmit={manageFile}>
            <div className="dialog-heading"><h2 id="file-action-title">{fileAction.action === 'rename' ? 'Rename file' : 'Delete file?'}</h2></div>
            {fileAction.action === 'rename'
              ? <label>File name<input name="name" required maxLength={120} defaultValue={(fileAction.file.name || fileAction.file.filename).replace(/\.[^.]+$/, '')} autoFocus /><small>The file extension stays the same.</small></label>
              : <p>Delete <strong>{fileAction.file.name || fileAction.file.filename}</strong> {fileAction.onHost ? 'from ShareX' : 'from this device'}?</p>}
            <div className="dialog-actions">
              <button type="button" className="button subtle" onClick={() => fileDialog.current.close()} autoFocus={fileAction.action === 'delete'}>Cancel</button>
              <button type="submit" className={'button ' + (fileAction.action === 'delete' ? 'danger' : 'primary')}>{fileAction.action === 'rename' ? 'Rename' : 'Delete'}</button>
            </div>
          </form>}
        </dialog>
        <section className="library" aria-labelledby="files-title">
          <div className="section-heading library-heading"><div><h2 id="files-title">Your files</h2></div>
            <label className="search"><Search aria-hidden="true" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search files" aria-label="Search files" /></label>
          </div>
          <div className="library-tabs" aria-label="File location">
            <button aria-pressed={section === 'recent'} onClick={() => { setSection('recent'); setError(''); }}>On this device</button>
            <button aria-pressed={section === 'host'} disabled={!!busy} onClick={loadHostFiles}>On ShareX</button>
          </div>
          {(busy || notice || error) && <p className={error ? 'failure' : 'notice'} role={error ? 'alert' : 'status'}>{error || busy || notice}</p>}
          {visible.length ? <ul className="file-list">{visible.map(file => {
            const name = file.name || file.filename;
            return <li key={file.id}><button className="file-open" disabled={!!busy} onClick={() => section === 'host'
              ? run('Opening ShareX file…', async () => navigate({ id: newId(), name, type: extension(name), hostFile: file, blob: (await sdk.current.readFile(file.id)).blob }))
              : navigate(file)}><FileIcon type={file.type || extension(name)} /><span>{name}</span><time>{file.modified ? date.format(file.modified) : ''}</time><ArrowRight aria-hidden="true" /></button>
              <button type="button" className="file-action" disabled={!!busy} title="Rename file" aria-label={'Rename ' + name} onClick={() => chooseFileAction(file, 'rename')}><Pencil aria-hidden="true" /></button>
              <button type="button" className="file-action" disabled={!!busy} title="Delete file" aria-label={'Delete ' + name} onClick={() => chooseFileAction(file, 'delete')}><Trash2 aria-hidden="true" /></button>
            </li>;
          })}</ul> : !busy && <div className="empty"><FolderOpen aria-hidden="true" /><div>
            <strong>{section === 'host' && !connected ? 'Connect to ShareX to see your files' : query ? 'No matching files' : 'No saved files yet'}</strong>
            <p>{section === 'host' && !connected ? 'Open Office from a ShareX host or connect with the development bubble.' : query ? 'Try a different file name.' : 'Create or open a file, then save it to this location.'}</p>
          </div></div>}
        </section>
      </div>
      <footer className="office-credits">Editing powered by <a href="https://christophervr.github.io/ooxml/" target="_blank" rel="noreferrer">OOXML Office</a>, created by Christopher van Rooyen and contributors.</footer>
    </main>}
  </>;
}



