import { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import type { BlockStyle, LineDash } from '@/db/types';
import { shapeSpec } from './catalog';

export const DEFAULT_SHAPE_STYLE: Required<Pick<BlockStyle, 'stroke' | 'strokeWidth' | 'dash'>> & { fill: string | null } = {
  stroke: '#1d1d1f',
  strokeWidth: 3,
  dash: 'solid',
  fill: null,
};

export function dashArray(dash: LineDash | undefined, width: number): string | undefined {
  if (dash === 'dashed') return `${Math.max(6, width * 3)} ${Math.max(5, width * 2)}`;
  if (dash === 'dotted') return `0.1 ${Math.max(4, width * 2)}`;
  return undefined;
}

type Props = { shape: string; width: number; height: number; style: BlockStyle };

/** A library shape drawn into width×height, with an optional centered label. */
export const ShapeView = memo(function ShapeView({ shape, width, height, style }: Props) {
  const spec = shapeSpec(shape);
  const sw = style.strokeWidth ?? DEFAULT_SHAPE_STYLE.strokeWidth;
  const pad = sw / 2 + 1;
  const w = Math.max(1, width - pad * 2);
  const h = Math.max(1, height - pad * 2);
  const fill = spec.open ? 'none' : (style.fill ?? 'none');
  return (
    <View style={{ width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
        <G x={pad} y={pad}>
          <Path
            d={spec.d(w, h)}
            stroke={style.stroke ?? DEFAULT_SHAPE_STYLE.stroke}
            strokeWidth={sw}
            strokeDasharray={dashArray(style.dash, sw)}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={fill}
            fillRule={spec.evenOdd ? 'evenodd' : 'nonzero'}
          />
        </G>
      </Svg>
      {style.text ? (
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', padding: Math.min(width, height) * 0.14 }}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={6}
            style={{
              color: style.textColor ?? style.stroke ?? '#1d1d1f',
              fontSize: style.fontSize ?? 20,
              fontWeight: '600',
              textAlign: 'center',
            }}
          >
            {style.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
});
