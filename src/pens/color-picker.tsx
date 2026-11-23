import { useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { hexToHsv, hsvToHex } from './packs';

type Props = { color: string; width: number; onChange: (hex: string) => void };

const SQUARE_H = 150;
const HUE_H = 26;
const HUES = [0, 60, 120, 180, 240, 300, 360];

/** Saturation/brightness square plus a hue bar. Drag on either. */
export function ColorPicker({ color, width, onChange }: Props) {
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  // Follow outside changes (another swatch tapped) without an effect.
  const [lastColor, setLastColor] = useState(color);
  if (color !== lastColor) {
    setLastColor(color);
    if (hsvToHex(hsv.h, hsv.s, hsv.v) !== color) setHsv(hexToHsv(color));
  }

  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const update = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setLastColor(hex);
    onChange(hex);
  };

  const onSquare = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    update({ ...hsv, s: clamp(locationX / width), v: clamp(1 - locationY / SQUARE_H) });
  };
  const onHue = (e: GestureResponderEvent) => {
    update({ ...hsv, h: clamp(e.nativeEvent.locationX / width) * 359.9 });
  };
  const responder = (fn: (e: GestureResponderEvent) => void) => ({
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: fn,
    onResponderMove: fn,
  });

  const pure = hsvToHex(hsv.h, 1, 1);

  return (
    <View style={{ gap: 12 }}>
      <View {...responder(onSquare)} style={{ width, height: SQUARE_H, borderRadius: 12, overflow: 'hidden' }}>
        <Svg width={width} height={SQUARE_H} pointerEvents="none">
          <Defs>
            <LinearGradient id="sat" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#ffffff" />
              <Stop offset="1" stopColor={pure} />
            </LinearGradient>
            <LinearGradient id="val" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={SQUARE_H} fill="url(#sat)" />
          <Rect x={0} y={0} width={width} height={SQUARE_H} fill="url(#val)" />
        </Svg>
        <Knob x={hsv.s * width} y={(1 - hsv.v) * SQUARE_H} color={hsvToHex(hsv.h, hsv.s, hsv.v)} />
      </View>
      <View {...responder(onHue)} style={{ width, height: HUE_H, borderRadius: HUE_H / 2, overflow: 'hidden' }}>
        <Svg width={width} height={HUE_H} pointerEvents="none">
          <Defs>
            <LinearGradient id="hue" x1="0" y1="0" x2="1" y2="0">
              {HUES.map((h) => (
                <Stop key={h} offset={h / 360} stopColor={hsvToHex(h % 360, 1, 1)} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={HUE_H} fill="url(#hue)" />
        </Svg>
        <Knob x={(hsv.h / 360) * width} y={HUE_H / 2} color={pure} />
      </View>
    </View>
  );
}

function Knob({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x - 11,
        top: y - 11,
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 3,
        borderColor: '#fff',
        backgroundColor: color,
        boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
      }}
    />
  );
}
