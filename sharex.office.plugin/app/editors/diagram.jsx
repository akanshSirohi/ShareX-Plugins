import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from 'react';
import { VisioViewer } from 'visio-react-viewer';
import { createVsdx } from 'ooxml-core/visio';
import { useSource } from './use-source';

export default function Diagram({ file, api, collaboration, ribbonAddIns, customization, onReady, onDirty, onError, onCollaboration }) {
  const editor = useRef(null);
  const bytes = useSource(file, createVsdx, onError);
  const [ready, setReady] = useState(false);
  const reportError = useEffectEvent(onError);
  useEffect(() => {
    if (!bytes) return;
    let active = true;
    editor.current.load(bytes).then(() => { if (active) setReady(true); })
      .catch(error => { if (active) reportError(error); });
    return () => { active = false; };
  }, [bytes]);
  useEffect(() => { if (ready) onReady(true); }, [ready, onReady]);
  useImperativeHandle(api, () => ({
    getFile: () => ready ? editor.current?.exportVsdx()?.bytes : null,
    markClean: () => editor.current?.controller.markClean()
  }), [ready]);
  return <VisioViewer ref={editor} customization={customization} ribbonAddIns={ribbonAddIns} canEdit collaboration={ready ? collaboration : null}
    events={{
      'document-change': detail => onDirty(detail.kind !== 'save'),
      'document-error': detail => onError(detail?.error || 'Unable to open the drawing.'),
      'collaboration-change': onCollaboration
    }} style={{ height: '100%' }} />;
}
