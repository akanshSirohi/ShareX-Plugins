import { useImperativeHandle, useRef, useState } from 'react';
import { SpreadsheetEditor, createWorkbook } from '@christophervr/xlsx-react-viewer';
import { useSource } from './use-source';

const empty = async () => null;

export default function Spreadsheet({ file, title, api, collaboration, ribbonAddIns, customization, storage, onReady, onDirty, onError, onCollaboration }) {
  const editor = useRef(null);
  const bytes = useSource(file, empty, onError);
  const [workbook] = useState(() => file.blob ? undefined : createWorkbook());
  useImperativeHandle(api, () => ({
    getFile: () => editor.current?.save(),
    markClean: () => editor.current?.markClean()
  }), []);
  if (file.blob && !bytes) return null;
  return <SpreadsheetEditor ref={editor} customization={customization} storage={storage} ribbonAddIns={ribbonAddIns} {...(bytes ? { bytes } : { workbook })} fileName={title}
    collaboration={collaboration}
    onReady={() => { if (!bytes) onReady(true); }} onLoad={() => onReady(true)} onWorkbookError={onError} onDirtyChange={onDirty} onCollaborationChange={onCollaboration} style={{ height: '100%' }} />;
}


