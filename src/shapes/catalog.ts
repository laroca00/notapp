/**
 * Shape library for shape blocks. Each shape draws itself into a w×h box as an
 * SVG path, so proportions (arrow heads, rounded corners) stay right at any size.
 */
export type ShapeSpec = {
  id: string;
  title: string;
  category: ShapeCategory;
  /** Default height / width when the shape is placed. */
  aspect: number;
  d: (w: number, h: number) => string;
  /** Lines and arrows: never filled. */
  open?: boolean;
  /** Holes (rings, frames, tag hole) use the even-odd fill rule. */
  evenOdd?: boolean;
};

export type ShapeCategory = 'basic' | 'arrows' | 'symbols' | 'flow' | 'bubbles' | 'solid' | 'math' | 'labels';

export const SHAPE_CATEGORIES: { id: ShapeCategory; title: string }[] = [
  { id: 'basic', title: 'Temel' },
  { id: 'arrows', title: 'Oklar' },
  { id: 'symbols', title: 'Yıldız ve semboller' },
  { id: 'flow', title: 'Akış şeması' },
  { id: 'bubbles', title: 'Balonlar' },
  { id: 'solid', title: '3B' },
  { id: 'math', title: 'Matematik' },
  { id: 'labels', title: 'Etiket ve çerçeve' },
];

const r = (n: number) => Math.round(n * 100) / 100;

/** Polygon from points in 0–100 coordinates. */
const poly =
  (pts: [number, number][]) =>
  (w: number, h: number): string =>
    `M${pts.map(([x, y]) => `${r((x * w) / 100)} ${r((y * h) / 100)}`).join(' L')} Z`;

/**
 * Scales a path written in 0–100 coordinates. Only M, L, C, Q, S, T and Z
 * (pairs of numbers) are allowed in templates.
 */
const tpl =
  (template: string) =>
  (w: number, h: number): string => {
    let i = 0;
    return template.replace(/-?\d+(\.\d+)?/g, (m) => {
      const v = Number(m) / 100;
      return String(r(i++ % 2 === 0 ? v * w : v * h));
    });
  };

/** Ellipse in 0–100 coordinates. */
const ell = (cx: number, cy: number, rx: number, ry: number) => (w: number, h: number) => {
  const X = (cx * w) / 100;
  const Y = (cy * h) / 100;
  const RX = (rx * w) / 100;
  const RY = (ry * h) / 100;
  return `M${r(X - RX)} ${r(Y)} A${r(RX)} ${r(RY)} 0 1 0 ${r(X + RX)} ${r(Y)} A${r(RX)} ${r(RY)} 0 1 0 ${r(X - RX)} ${r(Y)} Z`;
};

const join =
  (...parts: ((w: number, h: number) => string)[]) =>
  (w: number, h: number) =>
    parts.map((p) => p(w, h)).join(' ');

/** Points on a circle, stretched to fill the 0–100 box. */
function radial(n: number, radius: (i: number) => number, rotation = -90): [number, number][] {
  const raw = Array.from({ length: n }, (_, i) => {
    const a = ((rotation + (i * 360) / n) * Math.PI) / 180;
    const k = radius(i);
    return [Math.cos(a) * k, Math.sin(a) * k] as [number, number];
  });
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return raw.map(([x, y]) => [((x - x0) / (x1 - x0 || 1)) * 100, ((y - y0) / (y1 - y0 || 1)) * 100]);
}

const regular = (n: number) => poly(radial(n, () => 1, n % 2 === 0 ? -90 + 180 / n : -90));
const star = (n: number, inner: number) => poly(radial(n * 2, (i) => (i % 2 === 0 ? 1 : inner)));

/** Two short lines forming an arrow head at (x2, y2), pointing away from (x1, y1). */
function head(x1: number, y1: number, x2: number, y2: number, size: number): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const s = 0.5;
  const p1 = [x2 - size * Math.cos(a - s), y2 - size * Math.sin(a - s)];
  const p2 = [x2 - size * Math.cos(a + s), y2 - size * Math.sin(a + s)];
  return `M${r(p1[0])} ${r(p1[1])} L${r(x2)} ${r(y2)} L${r(p2[0])} ${r(p2[1])}`;
}

const headSize = (w: number, h: number) => Math.max(10, Math.min(26, Math.max(w, h) * 0.12));

type Dir = 'right' | 'left' | 'up' | 'down';

/** Thick block arrow; built pointing right, then mirrored / turned. */
function blockArrow(dir: Dir) {
  return (w: number, h: number) => {
    const horizontal = dir === 'right' || dir === 'left';
    const L = horizontal ? w : h;
    const T = horizontal ? h : w;
    const headLen = Math.min(L * 0.45, T * 0.9);
    const shaft = T * 0.22;
    const pts: [number, number][] = [
      [0, T / 2 - shaft],
      [L - headLen, T / 2 - shaft],
      [L - headLen, 0],
      [L, T / 2],
      [L - headLen, T],
      [L - headLen, T / 2 + shaft],
      [0, T / 2 + shaft],
    ];
    const mapped = pts.map(([x, y]) => {
      switch (dir) {
        case 'right':
          return [x, y];
        case 'left':
          return [w - x, y];
        case 'down':
          return [y, x];
        case 'up':
          return [y, h - x];
      }
    });
    return `M${mapped.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} Z`;
  };
}

function doubleBlockArrow(vertical: boolean) {
  return (w: number, h: number) => {
    const L = vertical ? h : w;
    const T = vertical ? w : h;
    const headLen = Math.min(L * 0.3, T * 0.9);
    const shaft = T * 0.22;
    const pts: [number, number][] = [
      [0, T / 2],
      [headLen, 0],
      [headLen, T / 2 - shaft],
      [L - headLen, T / 2 - shaft],
      [L - headLen, 0],
      [L, T / 2],
      [L - headLen, T],
      [L - headLen, T / 2 + shaft],
      [headLen, T / 2 + shaft],
      [headLen, T],
    ];
    const mapped = pts.map(([x, y]) => (vertical ? [y, x] : [x, y]));
    return `M${mapped.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L')} Z`;
  };
}

const roundedRect = (w: number, h: number, rad: number) => {
  const k = Math.min(rad, w / 2, h / 2);
  return `M${r(k)} 0 L${r(w - k)} 0 A${r(k)} ${r(k)} 0 0 1 ${r(w)} ${r(k)} L${r(w)} ${r(h - k)} A${r(k)} ${r(k)} 0 0 1 ${r(w - k)} ${r(h)} L${r(k)} ${r(h)} A${r(k)} ${r(k)} 0 0 1 0 ${r(h - k)} L0 ${r(k)} A${r(k)} ${r(k)} 0 0 1 ${r(k)} 0 Z`;
};

const cylinder = (w: number, h: number) => {
  const ry = Math.min(h * 0.14, w * 0.25);
  const rx = w / 2;
  return `M0 ${r(ry)} A${r(rx)} ${r(ry)} 0 0 1 ${r(w)} ${r(ry)} L${r(w)} ${r(h - ry)} A${r(rx)} ${r(ry)} 0 0 1 0 ${r(h - ry)} Z M0 ${r(ry)} A${r(rx)} ${r(ry)} 0 0 0 ${r(w)} ${r(ry)}`;
};

const CLOUD = 'M25 85 C8 85 2 68 12 58 C2 45 15 28 30 33 C33 15 55 8 66 22 C78 12 96 22 92 40 C102 48 98 70 84 72 C86 82 76 88 66 85 Z';

export const SHAPES: ShapeSpec[] = [
  // Temel
  { id: 'rect', title: 'Dikdörtgen', category: 'basic', aspect: 0.7, d: poly([[0, 0], [100, 0], [100, 100], [0, 100]]) },
  { id: 'square', title: 'Kare', category: 'basic', aspect: 1, d: poly([[0, 0], [100, 0], [100, 100], [0, 100]]) },
  { id: 'rounded', title: 'Yuvarlak köşe', category: 'basic', aspect: 0.7, d: (w, h) => roundedRect(w, h, Math.min(w, h) * 0.18) },
  { id: 'circle', title: 'Daire', category: 'basic', aspect: 1, d: ell(50, 50, 50, 50) },
  { id: 'ellipse', title: 'Elips', category: 'basic', aspect: 0.62, d: ell(50, 50, 50, 50) },
  { id: 'triangle', title: 'Üçgen', category: 'basic', aspect: 0.87, d: poly([[50, 0], [100, 100], [0, 100]]) },
  { id: 'right-triangle', title: 'Dik üçgen', category: 'basic', aspect: 1, d: poly([[0, 0], [100, 100], [0, 100]]) },
  { id: 'diamond', title: 'Eşkenar dörtgen', category: 'basic', aspect: 1.2, d: poly([[50, 0], [100, 50], [50, 100], [0, 50]]) },
  { id: 'pentagon', title: 'Beşgen', category: 'basic', aspect: 0.95, d: regular(5) },
  { id: 'hexagon', title: 'Altıgen', category: 'basic', aspect: 0.87, d: poly(radial(6, () => 1, 0)) },
  { id: 'heptagon', title: 'Yedigen', category: 'basic', aspect: 0.97, d: regular(7) },
  { id: 'octagon', title: 'Sekizgen', category: 'basic', aspect: 1, d: regular(8) },
  { id: 'parallelogram', title: 'Paralelkenar', category: 'basic', aspect: 0.5, d: poly([[25, 0], [100, 0], [75, 100], [0, 100]]) },
  { id: 'trapezoid', title: 'Yamuk', category: 'basic', aspect: 0.6, d: poly([[22, 0], [78, 0], [100, 100], [0, 100]]) },
  { id: 'cross', title: 'Artı', category: 'basic', aspect: 1, d: poly([[35, 0], [65, 0], [65, 35], [100, 35], [100, 65], [65, 65], [65, 100], [35, 100], [35, 65], [0, 65], [0, 35], [35, 35]]) },
  { id: 'semicircle', title: 'Yarım daire', category: 'basic', aspect: 0.5, d: (w, h) => `M0 ${r(h)} A${r(w / 2)} ${r(h)} 0 0 1 ${r(w)} ${r(h)} Z` },
  { id: 'pie', title: 'Çeyrek daire', category: 'basic', aspect: 1, d: (w, h) => `M0 ${r(h)} L0 0 A${r(w)} ${r(h)} 0 0 1 ${r(w)} ${r(h)} Z` },
  { id: 'ring', title: 'Halka', category: 'basic', aspect: 1, evenOdd: true, d: join(ell(50, 50, 50, 50), ell(50, 50, 30, 30)) },
  { id: 'frame', title: 'Çerçeve', category: 'basic', aspect: 0.75, evenOdd: true, d: join(poly([[0, 0], [100, 0], [100, 100], [0, 100]]), poly([[12, 12], [88, 12], [88, 88], [12, 88]])) },
  { id: 'l-shape', title: 'L şekli', category: 'basic', aspect: 1, d: poly([[0, 0], [40, 0], [40, 60], [100, 60], [100, 100], [0, 100]]) },
  { id: 'line', title: 'Çizgi', category: 'basic', aspect: 0.08, open: true, d: (w, h) => `M0 ${r(h / 2)} L${r(w)} ${r(h / 2)}` },

  // Oklar
  { id: 'arrow-line', title: 'Ok', category: 'arrows', aspect: 0.25, open: true, d: (w, h) => `M0 ${r(h / 2)} L${r(w)} ${r(h / 2)} ${head(0, h / 2, w, h / 2, headSize(w, h))}` },
  {
    id: 'arrow-double-line',
    title: 'Çift yönlü ok',
    category: 'arrows',
    aspect: 0.25,
    open: true,
    d: (w, h) => `M0 ${r(h / 2)} L${r(w)} ${r(h / 2)} ${head(0, h / 2, w, h / 2, headSize(w, h))} ${head(w, h / 2, 0, h / 2, headSize(w, h))}`,
  },
  { id: 'arrow-right', title: 'Sağ ok', category: 'arrows', aspect: 0.55, d: blockArrow('right') },
  { id: 'arrow-left', title: 'Sol ok', category: 'arrows', aspect: 0.55, d: blockArrow('left') },
  { id: 'arrow-up', title: 'Yukarı ok', category: 'arrows', aspect: 1.8, d: blockArrow('up') },
  { id: 'arrow-down', title: 'Aşağı ok', category: 'arrows', aspect: 1.8, d: blockArrow('down') },
  { id: 'arrow-lr', title: 'Sağ-sol ok', category: 'arrows', aspect: 0.45, d: doubleBlockArrow(false) },
  { id: 'arrow-ud', title: 'Yukarı-aşağı ok', category: 'arrows', aspect: 2.2, d: doubleBlockArrow(true) },
  { id: 'chevron', title: 'Köşeli ok', category: 'arrows', aspect: 0.8, d: poly([[0, 0], [70, 0], [100, 50], [70, 100], [0, 100], [30, 50]]) },
  { id: 'home-plate', title: 'Adım', category: 'arrows', aspect: 0.5, d: poly([[0, 0], [78, 0], [100, 50], [78, 100], [0, 100]]) },
  {
    id: 'arrow-curved',
    title: 'Kavisli ok',
    category: 'arrows',
    aspect: 0.6,
    open: true,
    d: (w, h) => `M0 ${r(h * 0.9)} Q${r(w * 0.45)} ${r(-h * 0.35)} ${r(w)} ${r(h * 0.75)} ${head(w * 0.6, h * 0.05, w, h * 0.75, headSize(w, h))}`,
  },
  {
    id: 'arrow-elbow',
    title: 'Dirsek ok',
    category: 'arrows',
    aspect: 0.7,
    open: true,
    d: (w, h) => `M${r(headSize(w, h) / 2)} 0 L${r(headSize(w, h) / 2)} ${r(h * 0.8)} L${r(w)} ${r(h * 0.8)} ${head(0, h * 0.8, w, h * 0.8, headSize(w, h))}`,
  },
  {
    id: 'arrow-circle',
    title: 'Dönen ok',
    category: 'arrows',
    aspect: 1,
    open: true,
    d: (w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const rx = w * 0.4;
      const ry = h * 0.4;
      const ex = cx;
      const ey = cy - ry;
      return `M${r(cx + rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 1 ${r(ex)} ${r(ey)} ${head(ex - 10, ey, ex, ey, headSize(w, h))}`;
    },
  },
  {
    id: 'arrow-zigzag',
    title: 'Zikzak ok',
    category: 'arrows',
    aspect: 0.4,
    open: true,
    d: (w, h) => `M0 ${r(h * 0.8)} L${r(w * 0.3)} ${r(h * 0.2)} L${r(w * 0.55)} ${r(h * 0.8)} L${r(w)} ${r(h * 0.15)} ${head(w * 0.55, h * 0.8, w, h * 0.15, headSize(w, h))}`,
  },

  // Yıldız ve semboller
  { id: 'star4', title: '4 köşeli yıldız', category: 'symbols', aspect: 1, d: star(4, 0.38) },
  { id: 'star5', title: 'Yıldız', category: 'symbols', aspect: 0.95, d: star(5, 0.45) },
  { id: 'star6', title: '6 köşeli yıldız', category: 'symbols', aspect: 1, d: star(6, 0.55) },
  { id: 'star8', title: '8 köşeli yıldız', category: 'symbols', aspect: 1, d: star(8, 0.6) },
  { id: 'burst', title: 'Patlama', category: 'symbols', aspect: 1, d: star(16, 0.72) },
  { id: 'sparkle', title: 'Pırıltı', category: 'symbols', aspect: 1, d: tpl('M50 0 C55 35 65 45 100 50 C65 55 55 65 50 100 C45 65 35 55 0 50 C35 45 45 35 50 0 Z') },
  {
    id: 'heart',
    title: 'Kalp',
    category: 'symbols',
    aspect: 0.9,
    d: tpl('M50 25 C50 8 30 0 16 4 C2 9 -2 30 6 46 C14 62 34 78 50 98 C66 78 86 62 94 46 C102 30 98 9 84 4 C70 0 50 8 50 25 Z'),
  },
  { id: 'moon', title: 'Hilal', category: 'symbols', aspect: 1, d: tpl('M70 5 C35 10 15 35 15 55 C15 80 40 100 65 98 C80 97 92 90 98 80 C70 88 40 70 40 45 C40 25 52 10 70 5 Z') },
  { id: 'cloud', title: 'Bulut', category: 'symbols', aspect: 0.7, d: tpl(CLOUD) },
  { id: 'lightning', title: 'Şimşek', category: 'symbols', aspect: 1.4, d: poly([[58, 0], [12, 56], [44, 56], [32, 100], [88, 38], [56, 38], [74, 0]]) },
  { id: 'drop', title: 'Damla', category: 'symbols', aspect: 1.3, d: tpl('M50 0 C50 0 15 45 15 65 C15 85 32 100 50 100 C68 100 85 85 85 65 C85 45 50 0 50 0 Z') },
  { id: 'leaf', title: 'Yaprak', category: 'symbols', aspect: 1, d: tpl('M5 95 C5 40 40 5 95 5 C95 60 60 95 5 95 Z') },
  {
    id: 'sun',
    title: 'Güneş',
    category: 'symbols',
    aspect: 1,
    d: join(ell(50, 50, 24, 24), (w, h) =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        const x1 = w / 2 + Math.cos(a) * w * 0.33;
        const y1 = h / 2 + Math.sin(a) * h * 0.33;
        const x2 = w / 2 + Math.cos(a) * w * 0.48;
        const y2 = h / 2 + Math.sin(a) * h * 0.48;
        return `M${r(x1)} ${r(y1)} L${r(x2)} ${r(y2)}`;
      }).join(' '),
    ),
  },
  {
    id: 'smiley',
    title: 'Gülen yüz',
    category: 'symbols',
    aspect: 1,
    evenOdd: true,
    d: join(ell(50, 50, 50, 50), ell(34, 38, 6, 8), ell(66, 38, 6, 8), tpl('M28 60 C38 80 62 80 72 60 C62 70 38 70 28 60 Z')),
  },
  { id: 'check', title: 'Tik', category: 'symbols', aspect: 0.8, open: true, d: tpl('M5 55 L36 88 L95 10') },
  { id: 'x-mark', title: 'Çarpı', category: 'symbols', aspect: 1, open: true, d: tpl('M10 10 L90 90 M90 10 L10 90') },
  { id: 'flag', title: 'Bayrak', category: 'symbols', aspect: 1.1, d: tpl('M5 100 L5 0 L5 5 C30 -5 50 20 95 8 L95 55 C50 67 30 42 5 52 Z') },
  { id: 'shield', title: 'Kalkan', category: 'symbols', aspect: 1.15, d: tpl('M50 0 L100 15 C100 60 80 85 50 100 C20 85 0 60 0 15 Z') },
  { id: 'location', title: 'Konum', category: 'symbols', aspect: 1.35, evenOdd: true, d: join(tpl('M50 100 C50 100 8 58 8 38 C8 15 27 0 50 0 C73 0 92 15 92 38 C92 58 50 100 50 100 Z'), ell(50, 37, 16, 12)) },

  // Akış şeması
  { id: 'flow-process', title: 'İşlem', category: 'flow', aspect: 0.55, d: poly([[0, 0], [100, 0], [100, 100], [0, 100]]) },
  { id: 'flow-alt', title: 'Alternatif işlem', category: 'flow', aspect: 0.55, d: (w, h) => roundedRect(w, h, Math.min(w, h) * 0.22) },
  { id: 'flow-decision', title: 'Karar', category: 'flow', aspect: 0.65, d: poly([[50, 0], [100, 50], [50, 100], [0, 50]]) },
  {
    id: 'flow-terminator',
    title: 'Başla / Bitir',
    category: 'flow',
    aspect: 0.4,
    d: (w, h) => {
      const k = Math.min(h / 2, w / 2);
      return `M${r(k)} 0 L${r(w - k)} 0 A${r(k)} ${r(h / 2)} 0 0 1 ${r(w - k)} ${r(h)} L${r(k)} ${r(h)} A${r(k)} ${r(h / 2)} 0 0 1 ${r(k)} 0 Z`;
    },
  },
  { id: 'flow-data', title: 'Veri', category: 'flow', aspect: 0.5, d: poly([[20, 0], [100, 0], [80, 100], [0, 100]]) },
  { id: 'flow-document', title: 'Belge', category: 'flow', aspect: 0.65, d: tpl('M0 0 L100 0 L100 85 C75 70 60 100 30 92 C15 88 8 85 0 88 Z') },
  {
    id: 'flow-multidoc',
    title: 'Çoklu belge',
    category: 'flow',
    aspect: 0.7,
    d: tpl('M0 14 L86 14 L86 86 C65 74 52 100 26 93 C13 90 7 87 0 90 Z M7 7 L93 7 L93 14 M14 0 L100 0 L100 72 L93 72'),
  },
  { id: 'flow-predefined', title: 'Hazır işlem', category: 'flow', aspect: 0.55, d: join(poly([[0, 0], [100, 0], [100, 100], [0, 100]]), tpl('M12 0 L12 100 M88 0 L88 100')) },
  { id: 'flow-manual-input', title: 'Elle giriş', category: 'flow', aspect: 0.55, d: poly([[0, 28], [100, 0], [100, 100], [0, 100]]) },
  { id: 'flow-preparation', title: 'Hazırlık', category: 'flow', aspect: 0.5, d: poly([[18, 0], [82, 0], [100, 50], [82, 100], [18, 100], [0, 50]]) },
  { id: 'flow-database', title: 'Veritabanı', category: 'flow', aspect: 1.1, d: cylinder },
  { id: 'flow-delay', title: 'Gecikme', category: 'flow', aspect: 0.6, d: tpl('M0 0 L60 0 C85 0 100 25 100 50 C100 75 85 100 60 100 L0 100 Z') },
  { id: 'flow-offpage', title: 'Sayfa dışı bağlantı', category: 'flow', aspect: 1, d: poly([[0, 0], [100, 0], [100, 68], [50, 100], [0, 68]]) },
  { id: 'flow-manual-op', title: 'Elle işlem', category: 'flow', aspect: 0.55, d: poly([[0, 0], [100, 0], [80, 100], [20, 100]]) },
  { id: 'flow-connector', title: 'Bağlantı', category: 'flow', aspect: 1, d: ell(50, 50, 50, 50) },
  { id: 'flow-merge', title: 'Birleştir', category: 'flow', aspect: 0.87, d: poly([[0, 0], [100, 0], [50, 100]]) },
  { id: 'flow-stored', title: 'Saklanan veri', category: 'flow', aspect: 0.55, d: tpl('M15 0 L100 0 C90 20 90 80 100 100 L15 100 C5 80 5 20 15 0 Z') },

  // Balonlar
  {
    id: 'bubble-rect',
    title: 'Konuşma balonu',
    category: 'bubbles',
    aspect: 0.75,
    d: tpl('M8 0 L92 0 C96 0 100 4 100 8 L100 62 C100 66 96 70 92 70 L45 70 L22 98 L28 70 L8 70 C4 70 0 66 0 62 L0 8 C0 4 4 0 8 0 Z'),
  },
  {
    id: 'bubble-oval',
    title: 'Oval balon',
    category: 'bubbles',
    aspect: 0.75,
    d: tpl('M50 0 C78 0 100 15 100 36 C100 57 78 72 50 72 C44 72 38 71 33 70 L15 98 L20 65 C8 59 0 48 0 36 C0 15 22 0 50 0 Z'),
  },
  {
    id: 'bubble-thought',
    title: 'Düşünce balonu',
    category: 'bubbles',
    aspect: 0.85,
    d: join(
      tpl('M25 70 C8 70 2 56 12 48 C2 37 15 23 30 27 C33 12 55 6 66 18 C78 10 96 18 92 33 C102 40 98 58 84 60 C86 68 76 73 66 70 Z'),
      ell(24, 82, 6, 5),
      ell(13, 94, 3.5, 3),
    ),
  },
  { id: 'bubble-shout', title: 'Bağırma', category: 'bubbles', aspect: 0.8, d: star(12, 0.68) },
  { id: 'bubble-callout', title: 'Açıklama', category: 'bubbles', aspect: 0.75, d: join(poly([[0, 0], [100, 0], [100, 65], [0, 65]]), tpl('M30 65 L12 100')) },
  {
    id: 'bubble-round',
    title: 'Yuvarlak balon',
    category: 'bubbles',
    aspect: 0.9,
    d: tpl('M50 0 C78 0 100 20 100 45 C100 70 78 90 50 90 C45 90 40 89 36 88 L70 100 L22 82 C9 74 0 60 0 45 C0 20 22 0 50 0 Z'),
  },

  // 3B
  { id: 'cube', title: 'Küp', category: 'solid', aspect: 1, d: tpl('M0 25 L25 0 L100 0 L100 75 L75 100 L0 100 Z M0 25 L75 25 L75 100 M75 25 L100 0') },
  { id: 'cylinder', title: 'Silindir', category: 'solid', aspect: 1.2, d: cylinder },
  {
    id: 'cone',
    title: 'Koni',
    category: 'solid',
    aspect: 1.2,
    d: (w, h) => {
      const ry = Math.min(h * 0.1, w * 0.2);
      return `M${r(w / 2)} 0 L${r(w)} ${r(h - ry)} A${r(w / 2)} ${r(ry)} 0 0 1 0 ${r(h - ry)} Z`;
    },
  },
  { id: 'pyramid', title: 'Piramit', category: 'solid', aspect: 0.9, d: tpl('M45 0 L100 78 L62 100 L0 84 Z M45 0 L62 100') },
  { id: 'sphere', title: 'Küre', category: 'solid', aspect: 1, d: join(ell(50, 50, 50, 50), tpl('M0 50 C0 66 100 66 100 50')) },
  { id: 'prism', title: 'Prizma', category: 'solid', aspect: 0.75, d: tpl('M0 100 L22 30 L44 100 Z M22 30 L78 0 L100 70 L44 100 M78 0 L44 100') },
  { id: 'box3d', title: 'Kutu', category: 'solid', aspect: 0.7, d: tpl('M0 20 L30 0 L100 0 L100 80 L70 100 L0 100 Z M0 20 L70 20 L70 100 M70 20 L100 0') },

  // Matematik
  { id: 'm-plus', title: 'Artı', category: 'math', aspect: 1, open: true, d: tpl('M50 8 L50 92 M8 50 L92 50') },
  { id: 'm-minus', title: 'Eksi', category: 'math', aspect: 0.3, open: true, d: tpl('M5 50 L95 50') },
  { id: 'm-times', title: 'Çarpı', category: 'math', aspect: 1, open: true, d: tpl('M15 15 L85 85 M85 15 L15 85') },
  { id: 'm-divide', title: 'Bölü', category: 'math', aspect: 1, d: join(tpl('M8 47 L92 47 L92 53 L8 53 Z'), ell(50, 20, 8, 8), ell(50, 80, 8, 8)) },
  { id: 'm-equals', title: 'Eşittir', category: 'math', aspect: 0.6, open: true, d: tpl('M8 30 L92 30 M8 70 L92 70') },
  { id: 'm-notequal', title: 'Eşit değil', category: 'math', aspect: 0.8, open: true, d: tpl('M8 35 L92 35 M8 65 L92 65 M66 5 L34 95') },
  {
    id: 'm-axes',
    title: 'Koordinat ekseni',
    category: 'math',
    aspect: 1,
    open: true,
    d: (w, h) => {
      const s = headSize(w, h) * 0.8;
      return `M0 ${r(h / 2)} L${r(w)} ${r(h / 2)} M${r(w / 2)} ${r(h)} L${r(w / 2)} 0 ${head(0, h / 2, w, h / 2, s)} ${head(w / 2, h, w / 2, 0, s)}`;
    },
  },
  {
    id: 'm-quadrant',
    title: 'Grafik ekseni',
    category: 'math',
    aspect: 0.8,
    open: true,
    d: (w, h) => {
      const s = headSize(w, h) * 0.8;
      return `M4 0 L4 ${r(h - 4)} L${r(w)} ${r(h - 4)} ${head(4, h, 4, 0, s)} ${head(0, h - 4, w, h - 4, s)}`;
    },
  },
  {
    id: 'm-table',
    title: 'Tablo',
    category: 'math',
    aspect: 0.75,
    d: join(poly([[0, 0], [100, 0], [100, 100], [0, 100]]), tpl('M33.3 0 L33.3 100 M66.6 0 L66.6 100 M0 33.3 L100 33.3 M0 66.6 L100 66.6')),
  },
  {
    id: 'm-numberline',
    title: 'Sayı doğrusu',
    category: 'math',
    aspect: 0.15,
    open: true,
    d: (w, h) => {
      const ticks = Array.from({ length: 11 }, (_, i) => {
        const x = 8 + (i * (w - 16)) / 10;
        return `M${r(x)} ${r(h * 0.15)} L${r(x)} ${r(h * 0.85)}`;
      }).join(' ');
      return `M0 ${r(h / 2)} L${r(w)} ${r(h / 2)} ${ticks}`;
    },
  },
  { id: 'm-angle', title: 'Açı', category: 'math', aspect: 0.8, open: true, d: tpl('M5 95 L98 95 M5 95 L70 10 M38 95 C38 82 34 72 27 66') },
  { id: 'm-brace', title: 'Süslü parantez', category: 'math', aspect: 3, open: true, d: tpl('M80 0 C50 0 50 10 50 25 L50 40 C50 48 40 50 15 50 C40 50 50 52 50 60 L50 75 C50 90 50 100 80 100') },
  { id: 'm-bracket', title: 'Köşeli parantez', category: 'math', aspect: 3, open: true, d: tpl('M80 0 L30 0 L30 100 L80 100') },
  { id: 'm-paren', title: 'Parantez', category: 'math', aspect: 3, open: true, d: tpl('M75 0 C25 25 25 75 75 100') },
  { id: 'm-sine', title: 'Sinüs dalgası', category: 'math', aspect: 0.35, open: true, d: tpl('M0 50 C15 -15 35 -15 50 50 C65 115 85 115 100 50') },
  { id: 'm-parabola', title: 'Parabol', category: 'math', aspect: 0.9, open: true, d: tpl('M5 0 C30 130 70 130 95 0') },
  { id: 'm-root', title: 'Karekök', category: 'math', aspect: 0.6, open: true, d: tpl('M0 60 L15 52 L35 100 L55 0 L100 0') },

  // Etiket ve çerçeve
  { id: 'banner', title: 'Kurdele', category: 'labels', aspect: 0.3, d: poly([[0, 0], [100, 0], [88, 50], [100, 100], [0, 100], [12, 50]]) },
  {
    id: 'ribbon',
    title: 'Şerit',
    category: 'labels',
    aspect: 0.35,
    d: tpl('M14 0 L86 0 L86 70 L14 70 Z M14 25 L0 25 L8 55 L0 95 L22 95 L22 70 M86 25 L100 25 L92 55 L100 95 L78 95 L78 70'),
  },
  { id: 'tag', title: 'Etiket', category: 'labels', aspect: 0.5, evenOdd: true, d: join(poly([[22, 0], [100, 0], [100, 100], [22, 100], [0, 50]]), ell(18, 50, 4, 8)) },
  { id: 'seal', title: 'Rozet', category: 'labels', aspect: 1, d: star(20, 0.88) },
  {
    id: 'ticket',
    title: 'Bilet',
    category: 'labels',
    aspect: 0.45,
    d: (w, h) => {
      const k = h * 0.13;
      return `M0 0 L${r(w)} 0 L${r(w)} ${r(h / 2 - k)} A${r(k)} ${r(k)} 0 0 0 ${r(w)} ${r(h / 2 + k)} L${r(w)} ${r(h)} L0 ${r(h)} L0 ${r(h / 2 + k)} A${r(k)} ${r(k)} 0 0 0 0 ${r(h / 2 - k)} Z`;
    },
  },
  { id: 'bookmark', title: 'Ayraç', category: 'labels', aspect: 1.6, d: poly([[0, 0], [100, 0], [100, 100], [50, 78], [0, 100]]) },
  { id: 'double-frame', title: 'Çift çerçeve', category: 'labels', aspect: 0.7, d: join(poly([[0, 0], [100, 0], [100, 100], [0, 100]]), poly([[6, 6], [94, 6], [94, 94], [6, 94]])) },
  {
    id: 'plaque',
    title: 'Plaket',
    category: 'labels',
    aspect: 0.6,
    d: (w, h) => {
      const k = Math.min(w, h) * 0.16;
      return `M${r(k)} 0 L${r(w - k)} 0 A${r(k)} ${r(k)} 0 0 0 ${r(w)} ${r(k)} L${r(w)} ${r(h - k)} A${r(k)} ${r(k)} 0 0 0 ${r(w - k)} ${r(h)} L${r(k)} ${r(h)} A${r(k)} ${r(k)} 0 0 0 0 ${r(h - k)} L0 ${r(k)} A${r(k)} ${r(k)} 0 0 0 ${r(k)} 0 Z`;
    },
  },
  { id: 'note', title: 'Not kâğıdı', category: 'labels', aspect: 1, d: tpl('M0 0 L100 0 L100 78 L78 100 L0 100 Z M78 100 L78 78 L100 78') },
  { id: 'scroll', title: 'Parşömen', category: 'labels', aspect: 0.6, d: tpl('M10 10 L90 10 L90 90 L10 90 Z M10 10 C0 10 0 25 10 25 M90 75 C100 75 100 90 90 90') },
];

const BY_ID = new Map(SHAPES.map((s) => [s.id, s]));

export function shapeSpec(id: string): ShapeSpec {
  return BY_ID.get(id) ?? SHAPES[0];
}
