import { memo } from 'react';
import Svg, { Circle, Defs, G, Line, Path, Pattern, Rect } from 'react-native-svg';

import type { PatternId } from './cover-style';

/**
 * Pattern drawn over the cover color. Drawn in a 200-wide coordinate space and
 * stretched to the cover, so it looks the same on a small card and the editor.
 */
export const PatternLayer = memo(function PatternLayer({
  pattern,
  ink,
  aspect,
}: {
  pattern: PatternId;
  /** Light covers get dark motifs, dark covers get light ones. */
  ink: 'light' | 'dark';
  aspect: number;
}) {
  if (pattern === 'plain') return null;
  const W = 200;
  const H = Math.round(W * aspect);
  const fg = ink === 'light' ? '#ffffff' : '#3b2b2f';
  const id = `cover-${pattern}-${ink}`;

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute' }}>
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" {...tileSize(pattern)}>
          <Tile pattern={pattern} fg={fg} />
        </Pattern>
      </Defs>
      {pattern === 'marble' ? (
        <Marble W={W} H={H} fg={fg} />
      ) : (
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id})`} />
      )}
      {pattern === 'leather' ? (
        // Stitching just inside the edge.
        <Rect x={9} y={9} width={W - 18} height={H - 18} rx={8} fill="none" stroke={fg} strokeOpacity={0.45} strokeWidth={1.4} strokeDasharray="4 3" />
      ) : null}
    </Svg>
  );
});

function tileSize(p: PatternId): { width: number; height: number } {
  switch (p) {
    case 'floral':
      return { width: 40, height: 40 };
    case 'hearts':
    case 'stars':
      return { width: 34, height: 34 };
    case 'grid':
      return { width: 14, height: 14 };
    case 'dots':
      return { width: 18, height: 18 };
    case 'stripes':
      return { width: 22, height: 22 };
    case 'linen':
      return { width: 4, height: 4 };
    case 'leather':
      return { width: 9, height: 9 };
    default:
      return { width: 20, height: 20 };
  }
}

function Flower({ x, y, r, fg }: { x: number; y: number; r: number; fg: string }) {
  return (
    <G opacity={0.5}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Circle key={a} cx={x + r * Math.cos((a * Math.PI) / 180)} cy={y + r * Math.sin((a * Math.PI) / 180)} r={r * 0.75} fill={fg} />
      ))}
      <Circle cx={x} cy={y} r={r * 0.55} fill="#ffd76a" />
    </G>
  );
}

function Tile({ pattern, fg }: { pattern: PatternId; fg: string }) {
  switch (pattern) {
    case 'floral':
      return (
        <G>
          <Flower x={10} y={10} r={4} fg={fg} />
          <Flower x={30} y={30} r={3} fg={fg} />
          <Circle cx={30} cy={8} r={1.2} fill={fg} opacity={0.5} />
          <Circle cx={8} cy={30} r={1.2} fill={fg} opacity={0.5} />
        </G>
      );
    case 'dots':
      return (
        <G opacity={0.4}>
          <Circle cx={4.5} cy={4.5} r={2.4} fill={fg} />
          <Circle cx={13.5} cy={13.5} r={2.4} fill={fg} />
        </G>
      );
    case 'grid':
      return <Path d="M0 0 H14 M0 0 V14" stroke={fg} strokeOpacity={0.28} strokeWidth={0.8} />;
    case 'stripes':
      return <Path d="M-6 28 L28 -6 M-6 17 L17 -6 M5 28 L28 5" stroke={fg} strokeOpacity={0.22} strokeWidth={4} />;
    case 'hearts':
      return (
        <G opacity={0.4}>
          <Path d="M9 14 C5 11 3 9 4.5 6.5 C6 4.5 8 5 9 6.6 C10 5 12 4.5 13.5 6.5 C15 9 13 11 9 14 Z" fill={fg} />
          <Path d="M26 31 C23 29 21.5 27.5 22.6 25.6 C23.7 24.1 25.2 24.5 26 25.7 C26.8 24.5 28.3 24.1 29.4 25.6 C30.5 27.5 29 29 26 31 Z" fill={fg} />
        </G>
      );
    case 'stars':
      return (
        <G opacity={0.45}>
          <Path d="M9 3 L10.6 7.4 L15 7.6 L11.5 10.4 L12.7 14.8 L9 12.2 L5.3 14.8 L6.5 10.4 L3 7.6 L7.4 7.4 Z" fill={fg} />
          <Circle cx={26} cy={25} r={1.4} fill={fg} />
          <Circle cx={29} cy={10} r={0.9} fill={fg} />
        </G>
      );
    case 'linen':
      return (
        <G>
          <Line x1={0} y1={0.5} x2={4} y2={0.5} stroke={fg} strokeOpacity={0.12} strokeWidth={0.6} />
          <Line x1={0.5} y1={0} x2={0.5} y2={4} stroke={fg} strokeOpacity={0.09} strokeWidth={0.6} />
        </G>
      );
    case 'leather':
      return (
        <G opacity={0.1}>
          <Circle cx={2} cy={3} r={0.9} fill={fg} />
          <Circle cx={6.5} cy={1.5} r={0.6} fill={fg} />
          <Circle cx={5} cy={7} r={1} fill={fg} />
        </G>
      );
    default:
      return null;
  }
}

/** Soft veins across the cover. */
function Marble({ W, H, fg }: { W: number; H: number; fg: string }) {
  const veins = [
    `M-10 ${H * 0.15} C${W * 0.3} ${H * 0.05} ${W * 0.5} ${H * 0.35} ${W + 10} ${H * 0.22}`,
    `M-10 ${H * 0.45} C${W * 0.25} ${H * 0.55} ${W * 0.6} ${H * 0.3} ${W + 10} ${H * 0.5}`,
    `M-10 ${H * 0.8} C${W * 0.35} ${H * 0.7} ${W * 0.55} ${H * 0.95} ${W + 10} ${H * 0.78}`,
    `M${W * 0.2} -10 C${W * 0.35} ${H * 0.3} ${W * 0.1} ${H * 0.6} ${W * 0.3} ${H + 10}`,
  ];
  return (
    <G>
      {veins.map((d, i) => (
        <G key={d}>
          <Path d={d} stroke={fg} strokeOpacity={0.12} strokeWidth={10 - i * 2} fill="none" />
          <Path d={d} stroke={fg} strokeOpacity={0.35} strokeWidth={1.2} fill="none" />
        </G>
      ))}
    </G>
  );
}
