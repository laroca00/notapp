import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CanvasTool, DashStyle, InkKind } from 'notebook-native';

import { getSetting, setSetting } from '@/db/settings';
import { usePreferences } from '@/hooks/use-preferences';
import { withAlpha } from '@/pens/packs';

export type PenPreset = {
  kind: InkKind;
  color: string;
  width: number;
  /** 0.05–1; markers default to half so text under them stays readable. */
  opacity?: number;
  dash?: DashStyle;
  name?: string;
};

export type EraserSettings = { type: 'vector' | 'pixel'; width: number };

export type ActiveTool =
  | { type: 'slot'; index: number }
  | { type: 'eraser' }
  | { type: 'lasso' }
  | { type: 'laser' };

export const INK_KINDS: { kind: InkKind; label: string; min: number; max: number; preset: number }[] = [
  { kind: 'pen', label: 'Tükenmez', min: 0.5, max: 20, preset: 2.5 },
  { kind: 'fountain', label: 'Dolma kalem', min: 1, max: 24, preset: 4 },
  { kind: 'monoline', label: 'Keçeli', min: 0.5, max: 20, preset: 3 },
  { kind: 'pencil', label: 'Kurşun kalem', min: 1, max: 24, preset: 4 },
  { kind: 'marker', label: 'Fosforlu', min: 6, max: 60, preset: 18 },
  { kind: 'watercolor', label: 'Suluboya', min: 4, max: 60, preset: 20 },
  { kind: 'crayon', label: 'Pastel boya', min: 4, max: 40, preset: 12 },
];

export function inkInfo(kind: InkKind) {
  return INK_KINDS.find((k) => k.kind === kind) ?? INK_KINDS[0];
}

export function defaultOpacity(kind: InkKind): number {
  return kind === 'marker' ? 0.5 : 1;
}

export const DEFAULT_PENS: PenPreset[] = [
  { kind: 'pen', color: '#111111', width: 2.5 },
  { kind: 'pen', color: '#1a56db', width: 2.5 },
  { kind: 'pen', color: '#e02424', width: 2.5 },
  { kind: 'fountain', color: '#0e3a6e', width: 4 },
  { kind: 'pencil', color: '#5f6368', width: 4 },
  { kind: 'marker', color: '#ffd400', width: 18 },
  { kind: 'marker', color: '#ff2079', width: 18, name: 'Neon fosforlu' },
  { kind: 'monoline', color: '#0e9f6e', width: 3, dash: 'dashed', name: 'Kesikli' },
];

export const MAX_PENS = 16;

const sameTool = (a: ActiveTool, b: ActiveTool) =>
  a.type === b.type && (a.type !== 'slot' || a.index === (b as { index: number }).index);

const KNOWN_KINDS = new Set(INK_KINDS.map((k) => k.kind));

export function usePens() {
  const db = useSQLiteContext();
  const { prefs } = usePreferences();
  const [pens, setPens] = useState<PenPreset[]>(DEFAULT_PENS);
  const [active, setActive] = useState<ActiveTool>({ type: 'slot', index: 0 });
  const [eraser, setEraserState] = useState<EraserSettings>({ type: 'vector', width: 16 });
  const previous = useRef<ActiveTool>({ type: 'eraser' });

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await getSetting<PenPreset[]>(db, 'pens', DEFAULT_PENS);
      const savedActive = await getSetting<ActiveTool>(db, 'activeTool', { type: 'slot', index: 0 });
      const savedEraser = await getSetting<EraserSettings>(db, 'eraser', { type: 'vector', width: 16 });
      if (!alive) return;
      const valid = Array.isArray(saved) ? saved.filter((p) => p && KNOWN_KINDS.has(p.kind)) : [];
      const list = valid.length ? valid : DEFAULT_PENS;
      setPens(list);
      setActive(savedActive.type === 'slot' && savedActive.index >= list.length ? { type: 'slot', index: 0 } : savedActive);
      setEraserState(savedEraser);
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

  const savePens = useCallback(
    (next: PenPreset[]) => {
      setSetting(db, 'pens', next);
      return next;
    },
    [db],
  );

  const updatePen = useCallback(
    (index: number, pen: PenPreset) => setPens((list) => savePens(list.map((p, i) => (i === index ? pen : p)))),
    [savePens],
  );

  /** Adds a copy of `from` (or a black pen) at the end and selects it. Returns its index. */
  const addPen = useCallback(
    (from?: PenPreset) => {
      let index = -1;
      setPens((list) => {
        if (list.length >= MAX_PENS) return list;
        index = list.length;
        return savePens([...list, { ...(from ?? { kind: 'pen', color: '#111111', width: 2.5 }), name: undefined }]);
      });
      if (index >= 0) select({ type: 'slot', index });
      return index;
    },
    [savePens, select],
  );

  const removePen = useCallback(
    (index: number) => {
      setPens((list) => (list.length <= 1 ? list : savePens(list.filter((_, i) => i !== index))));
      setActive((a) => (a.type === 'slot' && a.index >= index ? { type: 'slot', index: Math.max(0, a.index - 1) } : a));
    },
    [savePens],
  );

  /** Moves the pen at `index` one place left (-1) or right (+1). Returns the new index. */
  const movePen = useCallback(
    (index: number, delta: -1 | 1) => {
      const to = index + delta;
      setPens((list) => {
        if (to < 0 || to >= list.length) return list;
        const next = [...list];
        [next[index], next[to]] = [next[to], next[index]];
        return savePens(next);
      });
      setActive((a) => (a.type === 'slot' && a.index === index ? { type: 'slot', index: to } : a));
      return to;
    },
    [savePens],
  );

  const setEraser = useCallback(
    (next: EraserSettings) => {
      setEraserState(next);
      setSetting(db, 'eraser', next);
    },
    [db],
  );

  const canvasTool: CanvasTool = useMemo(() => {
    const snap = prefs.shapeSnap;
    if (active.type === 'eraser')
      return { kind: eraser.type === 'pixel' ? 'pixelEraser' : 'eraser', color: '#000000', width: eraser.width, snap };
    if (active.type === 'lasso') return { kind: 'lasso', color: '#000000', width: 1, snap };
    if (active.type === 'laser') return { kind: 'laser', color: '#ff2d55', width: 4, snap: false };
    const pen = pens[active.index] ?? pens[0];
    const opacity = pen.opacity ?? defaultOpacity(pen.kind);
    return { kind: pen.kind, color: withAlpha(pen.color, opacity), width: pen.width, dash: pen.dash ?? 'solid', snap };
  }, [active, pens, eraser, prefs.shapeSnap]);

  return { pens, active, select, swapToPrevious, updatePen, addPen, removePen, movePen, eraser, setEraser, canvasTool };
}
