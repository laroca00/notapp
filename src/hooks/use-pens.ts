import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CanvasTool } from 'notebook-native';

import { getSetting, setSetting } from '@/db/settings';

export type PenPreset = { kind: 'pen' | 'pencil' | 'marker'; color: string; width: number };
export type ActiveTool = { type: 'slot'; index: number } | { type: 'eraser' } | { type: 'lasso' };

export const DEFAULT_PENS: PenPreset[] = [
  { kind: 'pen', color: '#111111', width: 2.5 },
  { kind: 'pen', color: '#1a56db', width: 2.5 },
  { kind: 'pen', color: '#e02424', width: 2.5 },
  { kind: 'pen', color: '#0e9f6e', width: 2.5 },
  { kind: 'marker', color: '#ffd400', width: 18 },
  { kind: 'pencil', color: '#5f6368', width: 4 },
];

export const WIDTHS = { pen: [1.5, 2.5, 4, 7], pencil: [2, 4, 7, 12], marker: [10, 18, 28, 40] } as const;

const sameTool = (a: ActiveTool, b: ActiveTool) =>
  a.type === b.type && (a.type !== 'slot' || a.index === (b as { index: number }).index);

export function usePens() {
  const db = useSQLiteContext();
  const [pens, setPens] = useState<PenPreset[]>(DEFAULT_PENS);
  const [active, setActive] = useState<ActiveTool>({ type: 'slot', index: 0 });
  const previous = useRef<ActiveTool>({ type: 'eraser' });

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await getSetting<PenPreset[]>(db, 'pens', DEFAULT_PENS);
      const savedActive = await getSetting<ActiveTool>(db, 'activeTool', { type: 'slot', index: 0 });
      if (!alive) return;
      setPens(saved.length === DEFAULT_PENS.length ? saved : DEFAULT_PENS);
      setActive(savedActive);
    })();
    return () => {
      alive = false;
    };
  }, [db]);

  const select = useCallback(
    (tool: ActiveTool) => {
      setActive((current) => {
        if (!sameTool(current, tool)) previous.current = current;
        return tool;
      });
      setSetting(db, 'activeTool', tool);
    },
    [db],
  );

  // Apple Pencil double-tap / squeeze: jump back to the last tool.
  const swapToPrevious = useCallback(() => {
    select(previous.current);
  }, [select]);

  const updatePen = useCallback(
    (index: number, pen: PenPreset) => {
      setPens((list) => {
        const next = list.map((p, i) => (i === index ? pen : p));
        setSetting(db, 'pens', next);
        return next;
      });
    },
    [db],
  );

  const canvasTool: CanvasTool = useMemo(() => {
    if (active.type === 'eraser') return { kind: 'eraser', color: '#000000', width: 10 };
    if (active.type === 'lasso') return { kind: 'lasso', color: '#000000', width: 1 };
    const pen = pens[active.index] ?? pens[0];
    // Markers are drawn translucent so text under them stays readable.
    const color = pen.kind === 'marker' && pen.color.length === 7 ? `${pen.color}80` : pen.color;
    return { kind: pen.kind, color, width: pen.width };
  }, [active, pens]);

  return { pens, active, select, swapToPrevious, updatePen, canvasTool };
}
