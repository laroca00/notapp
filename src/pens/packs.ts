export type PenPack = { id: string; title: string; colors: string[] };

/** Twelve colors each, shown in the pen editor. Chosen in Ayarlar › Kalem renkleri. */
export const PEN_PACKS: PenPack[] = [
  {
    id: 'classic',
    title: 'Klasik',
    colors: ['#111111', '#5f6368', '#1a56db', '#0e9f6e', '#e02424', '#ff8a00', '#9061f9', '#e74694', '#0694a2', '#8b5a2b', '#ffd400', '#ffffff'],
  },
  {
    id: 'pastel',
    title: 'Pastel',
    colors: ['#f4a7b9', '#f7c59f', '#f9e79f', '#b5e7a0', '#a0d9d9', '#a7c7f2', '#c3b1e1', '#f2b5d4', '#e8c4a2', '#cfd8dc', '#ffd6e0', '#d7f9f1'],
  },
  {
    id: 'neon',
    title: 'Neon',
    colors: ['#ff2079', '#ff6b00', '#ffe600', '#39ff14', '#00f0ff', '#2979ff', '#b026ff', '#ff00e6', '#00ff9f', '#ff3131', '#fdfd96', '#1b1b1b'],
  },
  {
    id: 'vintage',
    title: 'Vintage',
    colors: ['#3d2b1f', '#7b4b2a', '#a0522d', '#c08a3e', '#6b8e23', '#556b2f', '#2f4f4f', '#4a6670', '#8b3a3a', '#b5654a', '#d8c3a5', '#704f6e'],
  },
];

export function packColors(id: string): string[] {
  return (PEN_PACKS.find((p) => p.id === id) ?? PEN_PACKS[0]).colors;
}

/** HSV (h 0–360, s/v 0–1) → #rrggbb. */
export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(5))}${to(f(3))}${to(f(1))}`;
}

/** #rrggbb → HSV. */
export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16) || 0;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

/** Most recent first, no duplicates, at most `max`. */
export function rememberColor(list: string[], color: string, max = 12): string[] {
  return [color, ...list.filter((c) => c.toLowerCase() !== color.toLowerCase())].slice(0, max);
}

/** #rrggbb + opacity (0–1) → #rrggbbaa. Opaque colors stay six digits. */
export function withAlpha(hex: string, opacity: number): string {
  const base = hex.length >= 7 ? hex.slice(0, 7) : hex;
  if (opacity >= 0.999) return base;
  const a = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${base}${a}`;
}

/** Highlighter colors: bright, meant to be drawn at half opacity. */
export const HIGHLIGHTER_COLORS = ['#ffd400', '#ff2079', '#39ff14', '#00f0ff', '#ff8a00', '#b026ff', '#ff6b9d', '#7cfcff'];
