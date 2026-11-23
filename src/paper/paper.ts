import type { SFSymbol } from 'expo-symbols';

import type { PaperKind } from '@/db/types';

export const PAPER_KINDS: { id: PaperKind; title: string; icon: SFSymbol }[] = [
  { id: 'lined', title: 'Çizgili', icon: 'line.3.horizontal' },
  { id: 'grid', title: 'Kareli', icon: 'squareshape.split.3x3' },
  { id: 'dot', title: 'Noktalı', icon: 'circle.grid.3x3' },
  { id: 'blank', title: 'Boş', icon: 'square' },
  { id: 'todo', title: 'Yapılacaklar', icon: 'checklist' },
  { id: 'weekly', title: 'Haftalık plan', icon: 'calendar' },
  { id: 'cornell', title: 'Cornell notu', icon: 'rectangle.split.2x1' },
];

export const PAPER_COLORS: { id: string; title: string }[] = [
  { id: '#fbfaf6', title: 'Beyaz' },
  { id: '#f6efdf', title: 'Krem' },
  { id: '#fde8ec', title: 'Pembe' },
  { id: '#e8f1fb', title: 'Mavi' },
  { id: '#e9f5ec', title: 'Yeşil' },
  { id: '#f1ebfa', title: 'Lila' },
  { id: '#2b2a2e', title: 'Gece' },
];

export const DEFAULT_PAPER: PaperKind = 'lined';
export const DEFAULT_PAPER_COLOR = '#fbfaf6';

const KINDS = new Set(PAPER_KINDS.map((k) => k.id));

/** Page setting wins, then the notebook's, then the app default from Ayarlar. */
export function resolvePaper(
  page: { paper: PaperKind | null; paper_color: string | null },
  notebookPaper: PaperKind | null | undefined,
  defaults: { paper: PaperKind; color: string },
): { kind: PaperKind; color: string } {
  const pick = [page.paper, notebookPaper, defaults.paper].find((k): k is PaperKind => !!k && KINDS.has(k));
  return { kind: pick ?? DEFAULT_PAPER, color: page.paper_color ?? defaults.color ?? DEFAULT_PAPER_COLOR };
}

/** Rule/ink tones that read on the paper color (light rules on dark paper). */
export function paperTones(color: string): { rule: string; margin: string; text: string; dark: boolean } {
  const dark = color.toLowerCase() === '#2b2a2e';
  return dark
    ? { rule: 'rgba(255,255,255,0.16)', margin: 'rgba(255,140,160,0.45)', text: 'rgba(255,255,255,0.55)', dark }
    : { rule: '#dfe3ea', margin: '#f1c9c9', text: '#9aa0a6', dark };
}
