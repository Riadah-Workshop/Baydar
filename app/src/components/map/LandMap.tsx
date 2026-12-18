import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { mapHtml, parseMapMsg, type MapCmd, type MapInit, type MapMsg } from './mapHtml';

// The package's combined iOS/Android/Windows prop types collapse to `never` under React 19's types; the props used here exist on both phones.
const View_ = WebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<unknown> }>;

export type LandMapHandle = { send: (cmd: MapCmd) => void };

/** Phones: the Leaflet page in a WebView. */
export const LandMap = forwardRef<LandMapHandle, { init: MapInit; onMessage: (m: MapMsg) => void }>(function LandMap({ init, onMessage }, ref) {
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const html = useMemo(() => mapHtml(init), []); // eslint-disable-line react-hooks/exhaustive-deps -- loaded once; later changes go through send()
  useImperativeHandle(ref, () => ({ send: (cmd) => web.current?.injectJavaScript(`window.baydar && window.baydar(${JSON.stringify(cmd)}); true;`) }), []);
  return (
    <View_ ref={web} originWhitelist={['*']} source={{ html, baseUrl: 'https://baydar.tech/' }} style={{ flex: 1 }}
      onMessage={(e: WebViewMessageEvent) => { const m = parseMapMsg(e.nativeEvent.data); if (m) onMessage(m); }}
      javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} />
  );
});
