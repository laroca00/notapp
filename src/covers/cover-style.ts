import type { SFSymbol } from 'expo-symbols';

import { parseJson, type CoverSticker, type Notebook } from '@/db/types';

export type PatternId =
  | 'plain'
  | 'floral'
  | 'dots'
  | 'grid'
  | 'stripes'
  | 'hearts'
  | 'stars'
  | 'marble'
  | 'linen'
  | 'leather';

export const COVER_PATTERNS: { id: PatternId; title: string }[] = [
  { id: 'plain', title: 'Düz' },
  { id: 'floral', title: 'Çiçekli' },
  { id: 'dots', title: 'Puantiye' },
  { id: 'grid', title: 'Kareli' },
  { id: 'stripes', title: 'Çizgili' },
  { id: 'hearts', title: 'Kalpli' },
  { id: 'stars', title: 'Yıldızlı' },
  { id: 'marble', title: 'Mermer' },
  { id: 'linen', title: 'Kumaş' },
  { id: 'leather', title: 'Deri' },
];

export const COVER_ICONS: SFSymbol[] = [
  'book.closed.fill',
  'heart.fill',
  'star.fill',
  'sparkles',
  'leaf.fill',
  'camera.macro',
  'moon.stars.fill',
  'sun.max.fill',
  'cloud.fill',
  'pawprint.fill',
  'cup.and.saucer.fill',
  'fork.knife',
  'graduationcap.fill',
  'pencil.and.scribble',
  'paintpalette.fill',
  'music.note',
  'airplane',
  'globe.europe.africa.fill',
  'house.fill',
  'gift.fill',
  'birthday.cake.fill',
  'dumbbell.fill',
  'brain.head.profile',
  'lightbulb.fill',
  'calendar',
  'checklist',
  'cart.fill',
  'banknote.fill',
  'stethoscope',
  'flask.fill',
];

/** cover_pattern is "<pattern>" or "<pattern>;band" (elastic band closure). */
export function parsePattern(value: string | null): { pattern: PatternId; band: boolean } {
  const [pattern, ...flags] = (value ?? 'plain').split(';');
  const known = COVER_PATTERNS.some((p) => p.id === pattern);
  return { pattern: known ? (pattern as PatternId) : 'plain', band: flags.includes('band') };
}

export function formatPattern(pattern: PatternId, band: boolean): string | null {
  if (pattern === 'plain' && !band) return null;
  return band ? `${pattern};band` : pattern;
}

/** Relative luminance (0 dark … 1 light) of a #rrggbb color. */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Text color that reads well on the cover color. */
export function inkOn(hex: string): { ink: string; soft: string } {
  return luminance(hex) > 0.45
    ? { ink: '#2b2326', soft: 'rgba(43,35,38,0.72)' }
    : { ink: '#ffffff', soft: 'rgba(255,255,255,0.82)' };
}

export type CoverData = Pick<
  Notebook,
  'title' | 'cover_text' | 'cover_color' | 'cover_pattern' | 'cover_image' | 'cover_stickers' | 'icon' | 'tags'
> & { locked?: number };

export function coverStickers(nb: Pick<Notebook, 'cover_stickers'>): CoverSticker[] {
  return parseJson<CoverSticker[]>(nb.cover_stickers, []);
}

export function notebookTags(nb: Pick<Notebook, 'tags'>): string[] {
  return parseJson<string[]>(nb.tags, []);
}
