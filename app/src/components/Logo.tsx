import React from 'react';
import Svg, { Ellipse, Path } from 'react-native-svg';

export function Logo({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel="شعار بيدر">
      <Path d="M118 13.9A88 88 0 1 1 82 13.9" fill="none" stroke="#1F4D3A" strokeWidth={11} strokeLinecap="round" />
      <Path d="M100 100C77 96 58 78 56 46 80 52 97 70 100 100Z" fill="#1F4D3A" />
      <Path d="M100 100C123 96 142 78 144 46 120 52 103 70 100 100Z" fill="#2E7D5B" />
      <Path d="M100 118V84" stroke="#1F4D3A" strokeWidth={6} strokeLinecap="round" />
      <Ellipse cx={100} cy={140} rx={17} ry={24} fill="#C8902E" />
      <Path d="M100 124V156" stroke="#F6F4EC" strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}
