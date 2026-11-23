import { formatPattern, inkOn, luminance, parsePattern } from './cover-style';

describe('cover style', () => {
  it('parses pattern and band flag, falling back to plain', () => {
    expect(parsePattern(null)).toEqual({ pattern: 'plain', band: false });
    expect(parsePattern('floral')).toEqual({ pattern: 'floral', band: false });
    expect(parsePattern('dots;band')).toEqual({ pattern: 'dots', band: true });
    expect(parsePattern('unknown;band')).toEqual({ pattern: 'plain', band: true });
  });

  it('formats back, storing nothing for a plain cover', () => {
    expect(formatPattern('plain', false)).toBeNull();
    expect(formatPattern('plain', true)).toBe('plain;band');
    expect(formatPattern('marble', false)).toBe('marble');
    expect(parsePattern(formatPattern('hearts', true))).toEqual({ pattern: 'hearts', band: true });
  });

  it('picks dark ink on light covers and white ink on dark covers', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#000000')).toBeCloseTo(0);
    expect(inkOn('#fde2e4').ink).toBe('#2b2326');
    expect(inkOn('#2f4858').ink).toBe('#ffffff');
  });
});
