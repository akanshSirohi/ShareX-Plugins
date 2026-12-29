export function fileMenuSaveOptions({ connected, ready, busy, format, onSave }) {
  function destination(id, label, description, enabled, asCopy = false) {
    return {
      id, label,
      render(container, context) {
        const doc = container.ownerDocument;
        const section = doc.createElement('section');
        section.dataset.sharexSaveDestination = id;
        section.style.cssText = 'max-width:38rem;padding:clamp(1rem,4vw,2.5rem);color:inherit';
        const heading = doc.createElement('h2');
        heading.textContent = label;
        const hint = doc.createElement('p');
        hint.textContent = description;
        const button = doc.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.disabled = !enabled || !ready || Boolean(busy);
        button.style.cssText = 'min-height:44px;padding:0 16px;border:1px solid currentColor;border-radius:7px;background:transparent;color:inherit;font:inherit';
        let input;
        const form = doc.createElement('form');
        if (asCopy) {
          const label = doc.createElement('label');
          label.textContent = 'File name ';
          input = doc.createElement('input');
          input.type = 'text';
          input.required = true;
          input.maxLength = 120;
          input.style.cssText = 'margin:0 12px 8px 0;min-height:36px;font:inherit';
          label.append(input);
          form.append(label);
        }
        button.type = 'submit';
        form.append(button);
        form.addEventListener('submit', event => {
          event.preventDefault();
          const name = input?.value.trim();
          if (input && !name) return;
          context.close();
          void onSave(id.startsWith('local') ? 'local' : 'host', name);
        });
        if (format !== 'pptx') section.append(heading);
        section.append(hint, form);
        container.append(section);
        return () => section.remove();
      }
    };
  }

  const pages = [
    destination('local', 'Save locally', 'Save this file to On this device in ShareX Office.', true),
    destination('local-copy', 'Save As locally', 'Create a separate file on this device.', true, true)
  ];
  if (format === 'vsdx') {
    const hint = connected ? 'Save to the file library on your connected ShareX host.' : 'Connect to a ShareX host to use this destination.';
    pages.push(
      destination('host', 'Save to ShareX', hint, connected),
      destination('host-copy', 'Save As to ShareX', hint, connected, true)
    );
  }
  return {
    ...(format === 'vsdx' ? { capabilities: { save: false } } : {}),
    backstage: { extraPages: pages }
  };
}
