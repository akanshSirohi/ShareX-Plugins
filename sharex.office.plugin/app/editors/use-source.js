import { useEffect, useState, useEffectEvent } from 'react';

export function useSource(file, create, onError) {
  const [bytes, setBytes] = useState(null);
  const reportError = useEffectEvent(onError);
  useEffect(() => {
    let active = true;
    const work = file.blob ? file.blob.arrayBuffer().then(buffer => new Uint8Array(buffer)) : create();
    work.then(result => { if (active) setBytes(result); })
      .catch(error => { if (active) reportError(error); });
    return () => { active = false; };
  }, [file, create]);
  return bytes;
}
