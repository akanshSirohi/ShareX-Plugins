import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from 'react';
import { WordEditor, createDocument } from 'docx-react-viewer';

export default function DocumentEditor({ file, title, api, collaboration, ribbonAddIns, customization, storage, onReady, onDirty, onError, onCollaboration }) {
  const editor = useRef(null);
  const [model] = useState(() => file.blob ? undefined : createDocument());
  const [ready, setReady] = useState(!file.blob);
  const reportError = useEffectEvent(onError);
  useEffect(() => {
    if (!file.blob) return;
    let active = true;
    file.blob.arrayBuffer().then(async buffer => {
      if (!active) return;
      await editor.current.load(new Uint8Array(buffer));
      if (active) setReady(true);
    }).catch(error => { if (active) reportError(error); });
    return () => { active = false; };
  }, [file]);
  useEffect(() => { if (ready) onReady(true); }, [ready, onReady]);
  useImperativeHandle(api, () => ({
    getFile: () => ready ? editor.current?.save() : null,
    markClean: () => editor.current?.markClean()
  }), [ready]);
  return <WordEditor ref={editor} customization={customization} storage={storage} ribbonAddIns={ribbonAddIns} documentModel={model} fileName={title} onDirtyChange={onDirty}
    onDocumentError={onError} onCollaborationChange={onCollaboration}
    collaboration={ready ? collaboration : null} style={{ height: '100%' }} />;
}


