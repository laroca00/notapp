import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Polygon } from 'react-native-svg';

import { imageUri } from '@/storage/images';
import { resolveSticker, type ArtId } from './catalog';

// Shadow drawn from the sticker's own alpha (not its box), like a die-cut sticker.
const stickerShadow = { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 1.5 } };

/** Draws any sticker id at the given box size. */
export const StickerView = memo(function StickerView({ id, width, height }: { id: string; width: number; height?: number }) {
  const sticker = resolveSticker(id);
  const h = height ?? width;
  if (!sticker) return <View style={{ width, height: h }} />;

  switch (sticker.kind) {
    case 'emoji':
      return (
        <View style={[{ width, height: h, alignItems: 'center', justifyContent: 'center' }, stickerShadow]}>
          <Text style={{ fontSize: Math.min(width, h) * 0.8, lineHeight: Math.min(width, h) * 0.98 }} allowFontScaling={false}>
            {sticker.emoji}
          </Text>
        </View>
      );
    case 'symbol':
      return (
        <View style={[{ width, height: h, alignItems: 'center', justifyContent: 'center' }, stickerShadow]}>
          <SymbolView name={sticker.name} size={Math.min(width, h) * 0.86} type="palette" colors={sticker.colors} />
        </View>
      );
    case 'label':
      return (
        <View style={[{ width, height: h, padding: h * 0.08 }, stickerShadow]}>
          <View
            style={{
              flex: 1,
              borderRadius: h * 0.3,
              borderCurve: 'continuous',
              backgroundColor: sticker.color,
              borderWidth: Math.max(2, h * 0.07),
              borderColor: '#fff',
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: h * 0.2,
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              allowFontScaling={false}
              style={{ color: sticker.ink, fontWeight: '800', fontSize: h * 0.4 }}
            >
              {sticker.text}
            </Text>
          </View>
        </View>
      );
    case 'art':
      return (
        <View style={[{ width, height: h }, stickerShadow]}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100">
            <Art art={sticker.art} colors={sticker.colors} />
          </Svg>
        </View>
      );
    case 'custom':
      return (
        <View style={[{ width, height: h }, stickerShadow]}>
          <Image source={{ uri: imageUri(sticker.file) }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
        </View>
      );
  }
});

// Every art shape is drawn twice: a thick white outline (the sticker's die-cut
// edge) and the colored shape on top.
const OUTLINE = { stroke: '#fff', strokeWidth: 9, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function Face({ x = 50, y = 52, size = 1 }: { x?: number; y?: number; size?: number }) {
  return (
    <G>
      <Circle cx={x - 9 * size} cy={y} r={2.6 * size} fill="#3b2b2f" />
      <Circle cx={x + 9 * size} cy={y} r={2.6 * size} fill="#3b2b2f" />
      <Path d={`M${x - 4 * size} ${y + 5 * size} Q${x} ${y + 9 * size} ${x + 4 * size} ${y + 5 * size}`} stroke="#3b2b2f" strokeWidth={1.8 * size} fill="none" strokeLinecap="round" />
      <Ellipse cx={x - 15 * size} cy={y + 6 * size} rx={4 * size} ry={2.4 * size} fill="#ff8fa3" opacity={0.6} />
      <Ellipse cx={x + 15 * size} cy={y + 6 * size} rx={4 * size} ry={2.4 * size} fill="#ff8fa3" opacity={0.6} />
    </G>
  );
}

function starPoints(cx: number, cy: number, outer: number, inner: number, n = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / n) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function Art({ art, colors }: { art: ArtId; colors: string[] }) {
  const [main, light] = colors;
  switch (art) {
    case 'heart': {
      const d = 'M50 88 C22 68 8 50 12 31 C16 13 39 9 50 27 C61 9 84 13 88 31 C92 50 78 68 50 88 Z';
      return (
        <G>
          <Path d={d} {...OUTLINE} fill="#fff" />
          <Path d={d} fill={main} />
          <Ellipse cx={30} cy={30} rx={7} ry={4.5} fill={light} opacity={0.8} transform="rotate(-30 30 30)" />
          <Face y={50} />
        </G>
      );
    }
    case 'star': {
      const pts = starPoints(50, 54, 44, 21);
      return (
        <G>
          <Polygon points={pts} {...OUTLINE} fill="#fff" />
          <Polygon points={pts} fill={main} strokeLinejoin="round" stroke={main} strokeWidth={4} />
          <Face y={58} size={0.8} />
        </G>
      );
    }
    case 'daisy': {
      const petals = Array.from({ length: 10 }, (_, i) => i * 36);
      return (
        <G>
          {petals.map((deg) => (
            <Ellipse key={`o${deg}`} cx={50} cy={24} rx={11} ry={20} {...OUTLINE} fill="#fff" transform={`rotate(${deg} 50 50)`} />
          ))}
          {petals.map((deg) => (
            <Ellipse key={deg} cx={50} cy={24} rx={10} ry={19} fill={main} stroke="#f1e6ea" strokeWidth={1} transform={`rotate(${deg} 50 50)`} />
          ))}
          <Circle cx={50} cy={50} r={15} fill={light} />
          <Face y={49} size={0.55} />
        </G>
      );
    }
    case 'cloud': {
      const d = 'M24 74 C10 74 6 58 18 52 C14 36 32 28 42 36 C46 20 72 18 76 38 C92 36 98 58 84 66 C86 72 80 76 74 74 Z';
      return (
        <G>
          <Path d={d} {...OUTLINE} fill="#fff" />
          <Path d={d} fill={main} stroke={light} strokeWidth={2.5} />
          <Face y={56} size={0.9} />
        </G>
      );
    }
    case 'rainbow': {
      const arcs = colors.map((c, i) => {
        const r = 40 - i * 8;
        return <Path key={c} d={`M${50 - r} 72 A${r} ${r} 0 0 1 ${50 + r} 72`} stroke={c} strokeWidth={8} fill="none" strokeLinecap="round" />;
      });
      return (
        <G>
          <Path d="M10 72 A40 40 0 0 1 90 72" stroke="#fff" strokeWidth={42} fill="none" strokeLinecap="round" />
          {arcs}
          <Circle cx={14} cy={76} r={9} fill="#fff" />
          <Circle cx={86} cy={76} r={9} fill="#fff" />
        </G>
      );
    }
    case 'moon': {
      const d = 'M60 10 A40 40 0 1 0 90 68 A31 31 0 1 1 60 10 Z';
      return (
        <G>
          <Path d={d} {...OUTLINE} fill="#fff" />
          <Path d={d} fill={main} />
          <Circle cx={30} cy={40} r={4} fill={light} />
          <Circle cx={40} cy={70} r={3} fill={light} />
          <Face x={36} y={56} size={0.6} />
        </G>
      );
    }
    case 'bow': {
      const left = 'M50 50 C34 30 10 30 12 50 C10 70 34 70 50 50 Z';
      const right = 'M50 50 C66 30 90 30 88 50 C90 70 66 70 50 50 Z';
      const tails = 'M46 54 L34 86 L44 82 L50 90 L56 82 L66 86 L54 54 Z';
      return (
        <G>
          {[tails, left, right].map((d) => (
            <Path key={`o${d}`} d={d} {...OUTLINE} fill="#fff" />
          ))}
          <Path d={tails} fill={main} />
          <Path d={left} fill={main} />
          <Path d={right} fill={main} />
          <Path d="M22 46 C26 40 34 40 40 46" stroke={light} strokeWidth={3} fill="none" strokeLinecap="round" />
          <Path d="M60 46 C66 40 74 40 78 46" stroke={light} strokeWidth={3} fill="none" strokeLinecap="round" />
          <Circle cx={50} cy={50} r={8} fill={main} stroke={light} strokeWidth={2.5} />
        </G>
      );
    }
    case 'sparkle': {
      const d = 'M50 6 C54 38 62 46 94 50 C62 54 54 62 50 94 C46 62 38 54 6 50 C38 46 46 38 50 6 Z';
      return (
        <G>
          <Path d={d} {...OUTLINE} fill="#fff" />
          <Path d={d} fill={main} />
          <Path d="M50 26 C52 44 56 48 74 50 C56 52 52 56 50 74 C48 56 44 52 26 50 C44 48 48 44 50 26 Z" fill={light} opacity={0.7} />
        </G>
      );
    }
  }
}
