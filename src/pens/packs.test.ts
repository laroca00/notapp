import { hexToHsv, hsvToHex, packColors, PEN_PACKS, rememberColor } from './packs';

describe('pen packs', () => {
  it('every pack has twelve colors', () => {
    for (const p of PEN_PACKS) expect(p.colors).toHaveLength(12);
    expect(packColors('missing')).toBe(PEN_PACKS[0].colors);
  });

  it('converts between HSV and hex', () => {
    expect(hsvToHex(0, 1, 1)).toBe('#ff0000');
    expect(hsvToHex(120, 1, 1)).toBe('#00ff00');
    expect(hsvToHex(0, 0, 0)).toBe('#000000');
    for (const hex of ['#1a56db', '#f4a7b9', '#3d2b1f']) {
      const { h, s, v } = hexToHsv(hex);
      expect(hsvToHex(h, s, v)).toBe(hex);
    }
  });

  it('remembers recent colors without duplicates', () => {
    expect(rememberColor(['#aaa', '#bbb'], '#BBB')).toEqual(['#BBB', '#aaa']);
    expect(rememberColor(Array.from({ length: 12 }, (_, i) => `#${i}`), '#new')).toHaveLength(12);
  });
});
