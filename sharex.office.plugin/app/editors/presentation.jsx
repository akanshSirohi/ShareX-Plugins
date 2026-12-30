import { useImperativeHandle, useRef, useState } from 'react';
import { PowerPointViewer, PptxI18nProvider, readStoredViewerPrefs } from 'pptx-react-viewer/no-i18next';
import { createPresentationFromOutline } from 'ooxml-core/pptx';
import 'pptx-react-viewer/styles';
import './presentation-ribbon.css';
import { useSource } from './use-source';

const translate = () => undefined;
const blank = () => createPresentationFromOutline([{ title: '' }]);

export default function PresentationEditor({ file, title, api, collaboration, ribbonAddIns, customization, storage, onReady, onDirty, onError, onCollaboration }) {
  const editor = useRef(null);
  const [defaultThemeKey] = useState(() => readStoredViewerPrefs().themeKey ??
    (window.matchMedia('(prefers-color-scheme: light)').matches ? 'vermilionLight' : 'vermilionDark'));
  const bytes = useSource(file, blank, onError);
  useImperativeHandle(api, () => ({ getFile: () => editor.current?.getContent() }), []);
  // PowerPoint resolves add-in icons through its own icon set. Use the button part for Workspace artwork.
  const tabs = ribbonAddIns.map(tab => ({
    ...tab,
    groups: tab.groups.map(group => ({
      ...group,
      commands: group.commands.map(({ icon, ...command }) => command)
    }))
  }));
  if (!bytes) return null;
  return <div data-pptx-viewer-scope style={{ height: '100%' }}>
    <PptxI18nProvider translate={translate} locale="en"><PowerPointViewer ref={editor} defaultThemeKey={defaultThemeKey} customization={customization} storage={storage} ribbonAddIns={tabs} content={bytes} fileName={title} canEdit
      onLoad={() => onReady(true)} onError={onError} onDirtyChange={onDirty} onCollaborationChange={onCollaboration}
      collaboration={collaboration ?? undefined} /></PptxI18nProvider>
  </div>;
}
