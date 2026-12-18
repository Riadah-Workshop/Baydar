import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { mapHtml, parseMapMsg, type MapCmd, type MapInit, type MapMsg } from './mapHtml';

export type LandMapHandle = { send: (cmd: MapCmd) => void };

/** Website: the same Leaflet page in an iframe; messages go through window.postMessage. */
export const LandMap = forwardRef<LandMapHandle, { init: MapInit; onMessage: (m: MapMsg) => void }>(function LandMap({ init, onMessage }, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(() => mapHtml(init), []); // eslint-disable-line react-hooks/exhaustive-deps -- loaded once; later changes go through send()
  const cb = useRef(onMessage); cb.current = onMessage;
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.source !== frame.current?.contentWindow) return; const m = parseMapMsg(e.data); if (m) cb.current(m); };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  useImperativeHandle(ref, () => ({ send: (cmd) => frame.current?.contentWindow?.postMessage(JSON.stringify({ ...cmd, to: 'baydar-map' }), '*') }), []);
  return React.createElement('iframe', {
    ref: frame, srcDoc: html, title: 'خريطة الأرض', 'data-testid': 'land-map',
    style: { border: 0, width: '100%', height: '100%', flex: 1, display: 'block' },
  });
});
