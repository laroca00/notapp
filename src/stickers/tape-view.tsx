import { memo } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import { resolveTape, type TapePattern } from './catalog';

/** A strip of washi tape with torn (zig-zag) ends, slightly see-through. */
export const TapeView = memo(function TapeView({ id, width, height }: { id: string; width: number; height: number }) {
  const tape = resolveTape(id);
  const tooth = Math.max(3, height / 6);
  const teeth = Math.max(2, Math.round(height / tooth));
  const step = height / teeth;

  // Outline: straight top/bottom edges, zig-zag left and right ends.
  let d = `M${tooth} 0 L${width - tooth} 0`;
  for (let i = 0; i < teeth; i++) {
    d += ` L${width - (i % 2 === 0 ? 0 : tooth)} ${(i + 0.5) * step} L${width - tooth} ${(i + 1) * step}`;
  }
  d += ` L${tooth} ${height}`;
  for (let i = teeth - 1; i >= 0; i--) {
    d += ` L${i % 2 === 0 ? 0 : tooth} ${(i + 0.5) * step} L${tooth} ${i * step}`;
  }
  d += ' Z';

  const clipId = `tape-${tape.id}`;
  const patId = `pat-${tape.id}`;
  return (
    <Svg width={width} height={height} opacity={0.88}>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={d} />
        </ClipPath>
        <Pattern id={patId} patternUnits="userSpaceOnUse" width={20} height={20}>
          <Motif tape={tape} />
        </Pattern>
      </Defs>
      <G clipPath={`url(#${clipId})`}>
        <Rect x={0} y={0} width={width} height={height} fill={tape.base} />
        <Rect x={0} y={0} width={width} height={height} fill={`url(#${patId})`} />
        {/* Paper texture: a lighter band near the top edge. */}
        <Rect x={0} y={0} width={width} height={height * 0.18} fill="#ffffff" opacity={0.25} />
      </G>
    </Svg>
  );
});

function Motif({ tape }: { tape: TapePattern }) {
  const ink = tape.ink;
  switch (tape.motif) {
    case 'dots':
      return (
        <G>
          <Circle cx={5} cy={5} r={2.6} fill={ink} />
          <Circle cx={15} cy={15} r={2.6} fill={ink} />
        </G>
      );
    case 'stripes':
      return <Path d="M-5 25 L25 -5 M5 25 L25 5 M-5 15 L15 -5" stroke={ink} strokeWidth={4} />;
    case 'grid':
      return <Path d="M0 0 L20 0 M0 0 L0 20 M10 0 L10 20 M0 10 L20 10" stroke={ink} strokeWidth={1.2} />;
    case 'flowers':
      return (
        <G>
          {[0, 72, 144, 216, 288].map((a) => (
            <Circle key={a} cx={10 + 3.2 * Math.cos((a * Math.PI) / 180)} cy={10 + 3.2 * Math.sin((a * Math.PI) / 180)} r={2.4} fill={ink} />
          ))}
          <Circle cx={10} cy={10} r={1.8} fill="#ffd54f" />
        </G>
      );
    case 'hearts':
      return <Path d="M10 15 C5 11 3 8 5 6 C7 4 9 5 10 7 C11 5 13 4 15 6 C17 8 15 11 10 15 Z" fill={ink} />;
    case 'plain':
      return null;
  }
}
