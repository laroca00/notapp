/** @jest-environment node */
import { buildPrompt, MAX_CONTEXT_CHARS, trimContext } from './assistant-prompt';
import { fold, makeSnippet, toFtsQuery } from './fold';

describe('fold', () => {
  it('maps Turkish letters one-to-one so offsets line up', () => {
    const s = 'İstanbul IŞIK Çağ Öğün ÜŞ';
    expect(fold(s)).toBe('istanbul isik cag ogun us');
    expect(fold(s)).toHaveLength(s.length);
  });

  it('builds a safe prefix query and ignores FTS syntax', () => {
    expect(toFtsQuery('Işık "OR" hız*')).toBe('"isik"* "or"* "hiz"*');
    expect(toFtsQuery('  ()* ')).toBeNull();
  });

  it('cuts a snippet around the first match, keeping original letters', () => {
    const text = 'a '.repeat(60) + 'Çözünürlük sabiti burada' + ' b'.repeat(60);
    const snip = makeSnippet(text, 'cozunurluk');
    expect(snip).toContain('Çözünürlük');
    expect(snip.startsWith('…')).toBe(true);
  });
});

describe('assistant prompt', () => {
  it('sends the bare question when there is no page text', () => {
    expect(buildPrompt('  Mitoz nedir? ', null)).toBe('Mitoz nedir?');
    expect(buildPrompt('Mitoz nedir?', { number: 3, text: '   ' })).toBe('Mitoz nedir?');
  });

  it('wraps page text as context', () => {
    const p = buildPrompt('Özetle', { number: 2, text: 'Hücre zarı' });
    expect(p).toContain('sayfa 2');
    expect(p).toContain('Hücre zarı');
    expect(p.endsWith('Özetle')).toBe(true);
  });

  it('keeps long context under the limit', () => {
    const long = 'Bu bir cümle. '.repeat(1000);
    expect(trimContext(long).length).toBeLessThanOrEqual(MAX_CONTEXT_CHARS + 2);
  });
});
