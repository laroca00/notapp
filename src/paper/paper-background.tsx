import { memo } from 'react';
import Svg, { Circle, Defs, G, Line, Pattern, Rect, Text as SvgText } from 'react-native-svg';

import type { PaperKind } from '@/db/types';
import { PAGE_HEIGHT, PAGE_WIDTH } from '@/theme';
import { paperTones } from './paper';

export const LINE_GAP = 34;
const TOP = 90;
const MARGIN = 72;
const CELL = 28;

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

/** The printed part of a page: rules, grid, dots or a planner layout. */
export const PaperBackground = memo(function PaperBackground({
  kind,
  color,
  height = PAGE_HEIGHT,
}: {
  kind: PaperKind;
  color: string;
  /** Page height in drawing units (pages come in several sizes). */
  height?: number;
}) {
  const t = paperTones(color);
  const W = PAGE_WIDTH;
  const H = height;

  return (
    <Svg width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Rect x={0} y={0} width={W} height={H} fill={color} />
      <Defs>
        <Pattern id="grid" patternUnits="userSpaceOnUse" width={CELL} height={CELL}>
          <Line x1={0} y1={0} x2={CELL} y2={0} stroke={t.rule} strokeWidth={1} />
          <Line x1={0} y1={0} x2={0} y2={CELL} stroke={t.rule} strokeWidth={1} />
        </Pattern>
        <Pattern id="dot" patternUnits="userSpaceOnUse" width={CELL} height={CELL}>
          <Circle cx={CELL / 2} cy={CELL / 2} r={1.6} fill={t.dark ? 'rgba(255,255,255,0.3)' : '#c4c9d2'} />
        </Pattern>
        <Pattern id="lines" patternUnits="userSpaceOnUse" width={W} height={LINE_GAP}>
          <Line x1={0} y1={0.5} x2={W} y2={0.5} stroke={t.rule} strokeWidth={1} />
        </Pattern>
      </Defs>
      <Layout kind={kind} t={t} W={W} H={H} />
    </Svg>
  );
});

function Layout({ kind, t, W, H }: { kind: PaperKind; t: ReturnType<typeof paperTones>; W: number; H: number }) {
  switch (kind) {
    case 'blank':
      return null;
    case 'grid':
      return <Rect x={0} y={0} width={W} height={H} fill="url(#grid)" />;
    case 'dot':
      return <Rect x={0} y={0} width={W} height={H} fill="url(#dot)" />;
    case 'lined':
      return (
        <G>
          <Rect x={0} y={TOP} width={W} height={H - TOP - 20} fill="url(#lines)" />
          <Line x1={MARGIN} y1={0} x2={MARGIN} y2={H} stroke={t.margin} strokeWidth={1.5} />
        </G>
      );
    case 'todo': {
      const rows = [];
      for (let y = 150; y < H - 60; y += 52) {
        rows.push(
          <G key={y}>
            <Rect x={60} y={y + 14} width={22} height={22} rx={5} fill="none" stroke={t.text} strokeWidth={1.6} />
            <Line x1={100} y1={y + 40} x2={W - 60} y2={y + 40} stroke={t.rule} strokeWidth={1} />
          </G>,
        );
      }
      return (
        <G>
          <SvgText x={60} y={100} fill={t.text} fontSize={26} fontWeight="700">
            Yapılacaklar
          </SvgText>
          <Line x1={60} y1={116} x2={W - 60} y2={116} stroke={t.margin} strokeWidth={2} />
          {rows}
        </G>
      );
    }
    case 'weekly': {
      const colW = (W - 60 * 2 - 20) / 2;
      const boxH = (H - 150 - 50 - 3 * 20) / 4;
      const boxes = DAYS.map((day, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        return { day, x: 60 + col * (colW + 20), y: 150 + row * (boxH + 20) };
      });
      const notes = { x: 60 + colW + 20, y: 150 + 3 * (boxH + 20) };
      return (
        <G>
          <SvgText x={60} y={100} fill={t.text} fontSize={26} fontWeight="700">
            Bu hafta
          </SvgText>
          {boxes.map((b) => (
            <G key={b.day}>
              <Rect x={b.x} y={b.y} width={colW} height={boxH} rx={14} fill="none" stroke={t.rule} strokeWidth={1.5} />
              <SvgText x={b.x + 16} y={b.y + 28} fill={t.text} fontSize={16} fontWeight="600">
                {b.day}
              </SvgText>
            </G>
          ))}
          <Rect x={notes.x} y={notes.y} width={colW} height={boxH} rx={14} fill="none" stroke={t.margin} strokeWidth={1.5} strokeDasharray="6 5" />
          <SvgText x={notes.x + 16} y={notes.y + 28} fill={t.text} fontSize={16} fontWeight="600">
            Notlar
          </SvgText>
        </G>
      );
    }
    case 'cornell': {
      const cue = 230;
      const summary = H - 230;
      return (
        <G>
          <Rect x={0} y={TOP} width={W} height={summary - TOP} fill="url(#lines)" />
          <Line x1={0} y1={TOP} x2={W} y2={TOP} stroke={t.margin} strokeWidth={2} />
          <Line x1={cue} y1={TOP} x2={cue} y2={summary} stroke={t.margin} strokeWidth={2} />
          <Line x1={0} y1={summary} x2={W} y2={summary} stroke={t.margin} strokeWidth={2} />
          <SvgText x={24} y={TOP + 28} fill={t.text} fontSize={14} fontWeight="600">
            Anahtar kelimeler
          </SvgText>
          <SvgText x={cue + 20} y={TOP + 28} fill={t.text} fontSize={14} fontWeight="600">
            Notlar
          </SvgText>
          <SvgText x={24} y={summary + 30} fill={t.text} fontSize={14} fontWeight="600">
            Özet
          </SvgText>
        </G>
      );
    }
  }
}
