import { paperTones, resolvePaper } from './paper';

const defaults = { paper: 'lined' as const, color: '#fbfaf6' };

describe('resolvePaper', () => {
  it('uses the page setting first, then the notebook, then the default', () => {
    expect(resolvePaper({ paper: 'grid', paper_color: '#fde8ec' }, 'dot', defaults)).toEqual({ kind: 'grid', color: '#fde8ec' });
    expect(resolvePaper({ paper: null, paper_color: null }, 'dot', defaults)).toEqual({ kind: 'dot', color: '#fbfaf6' });
    expect(resolvePaper({ paper: null, paper_color: null }, null, { paper: 'blank', color: '#f6efdf' })).toEqual({
      kind: 'blank',
      color: '#f6efdf',
    });
  });

  it('ignores unknown kinds', () => {
    expect(resolvePaper({ paper: 'nope' as never, paper_color: null }, null, defaults).kind).toBe('lined');
  });
});

describe('paperTones', () => {
  it('uses light rules on the dark paper', () => {
    expect(paperTones('#2b2a2e').dark).toBe(true);
    expect(paperTones('#fbfaf6').dark).toBe(false);
  });
});
