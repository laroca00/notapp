import type { SFSymbol } from 'expo-symbols';

import { PAGE_WIDTH } from '@/theme';

/** Every page is PAGE_WIDTH units wide; the size sets its height. */
export const PAGE_SIZES: { id: string; title: string; ratio: number; icon: SFSymbol }[] = [
  { id: 'a4', title: 'A4 dikey', ratio: 1.414, icon: 'doc' },
  { id: 'a4l', title: 'Yatay', ratio: 0.707, icon: 'rectangle' },
  { id: 'letter', title: 'Mektup', ratio: 1.294, icon: 'envelope' },
  { id: 'square', title: 'Kare', ratio: 1, icon: 'square' },
  { id: 'long', title: 'Uzun sayfa', ratio: 2.828, icon: 'rectangle.portrait.arrowtriangle.2.outward' },
];

const MIN_RATIO = 0.3;
const MAX_RATIO = 6;

/** Page height in drawing units. "r1.29" is a custom aspect (imported PDF pages). */
export function pageHeight(size: string | null | undefined): number {
  let ratio = 1.414;
  if (size?.startsWith('r')) {
    const r = Number(size.slice(1));
    if (Number.isFinite(r)) ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));
  } else if (size) {
    ratio = PAGE_SIZES.find((s) => s.id === size)?.ratio ?? ratio;
  }
  return Math.round(PAGE_WIDTH * ratio);
}

export function customSize(width: number, height: number): string {
  return `r${(height / width).toFixed(4)}`;
}

export function pageSizeTitle(size: string | null | undefined): string {
  if (size?.startsWith('r')) return 'Belge boyutu';
  return PAGE_SIZES.find((s) => s.id === (size ?? 'a4'))?.title ?? 'A4 dikey';
}
