import { create } from 'qrcode';
import React, { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

/** A QR code drawn with SVG, so it works the same on phones and in the browser, and prints sharply. */
export function QrCode({ value, size = 160 }: { value: string; size?: number }) {
  const { n, d } = useMemo(() => {
    const m = create(value, { errorCorrectionLevel: 'M' }).modules;
    let path = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) path += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { n: m.size + 8, d: path }; // 4-module quiet zone on each side
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="رمز QR">
      <Rect width={n} height={n} fill="#fff" />
      <Path d={d} fill="#000" />
    </Svg>
  );
}
