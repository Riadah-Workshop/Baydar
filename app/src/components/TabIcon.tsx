import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type TabIconName = 'home' | 'land' | 'herd' | 'requests' | 'admin' | 'account' | 'poultry' | 'money' | 'camera' | 'mic' | 'shop' | 'people';

export function TabIcon({ name, color, size = 24 }: { name: TabIconName; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && <Path {...p} d="M4 11l8-7 8 7v9H4z M10 20v-6h4v6" />}
      {name === 'land' && <Path {...p} d="M12 21V9 M12 13c-3 0-5-2-5-5 3 0 5 2 5 5z M12 13c3 0 5-2 5-5-3 0-5 2-5 5z M5 21h14" />}
      {name === 'herd' && <><Path {...p} d="M5 11c0-3 3-5 7-5s7 2 7 5-3 5-7 5-7-2-7-5z" /><Path {...p} d="M8 16v4M16 16v4" /></>}
      {name === 'requests' && <><Rect {...p} x={4} y={5} width={16} height={15} rx={2} /><Path {...p} d="M9 3v4M15 3v4M8 12h8M8 16h5" /></>}
      {name === 'admin' && <Path {...p} d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4" />}
      {name === 'poultry' && <><Path {...p} d="M12 3c3.5 0 6 5 6 9.5S15.3 20 12 20s-6-3-6-7.5S8.5 3 12 3z" /><Path {...p} d="M9 14h6" /></>}
      {name === 'money' && <><Rect {...p} x={3} y={6} width={18} height={12} rx={2} /><Circle {...p} cx={12} cy={12} r={3} /><Path {...p} d="M7 9v.01M17 15v.01" /></>}
      {name === 'camera' && <><Path {...p} d="M4 8h3l2-3h6l2 3h3v11H4z" /><Circle {...p} cx={12} cy={13} r={3.5} /></>}
      {name === 'mic' && <><Rect {...p} x={9} y={3} width={6} height={11} rx={3} /><Path {...p} d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>}
      {name === 'shop' && <><Path {...p} d="M4 9l1.5-5h13L20 9 M4 9h16v11H4z M4 9c0 2 1.5 3 4 3s4-1 4-3c0 2 1.5 3 4 3s4-1 4-3" /><Path {...p} d="M10 20v-5h4v5" /></>}
      {name === 'people' && <><Circle {...p} cx={9} cy={8} r={3} /><Circle {...p} cx={17} cy={9} r={2.5} /><Path {...p} d="M3 20c.8-3.5 3-5 6-5s5.2 1.5 6 5 M15 15.5c2.6-.6 5 .8 6 4" /></>}
      {name === 'account' && <><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>}
    </Svg>
  );
}
