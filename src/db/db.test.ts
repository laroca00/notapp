/** @jest-environment node */
import { exportSnapshot, importSnapshot, parseSnapshot } from './backup';
import { getSetting, setSetting } from './settings';
import { mergeNotebooks, movePage } from './merge';
import { addBlock, appendPage, createNotebook, deleteNotebook, listNotebooks, listPages, savePageDrawing, updateBlock } from './notebooks';
import { search } from './search';
import { createTestDb } from './test-db';
import type { Db } from './types';

const cover = (title: string, coverText = '') => ({ title, coverText, coverColor: '#333' });

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('search', () => {
  it('finds typed text across Turkish letter variants with prefix matching', async () => {
    const nb = await createNotebook(db, cover('Kimya'));
    const [page] = await listPages(db, nb);
    await addBlock(db, { pageId: page.id, type: 'text', x: 0, y: 0, w: 100, h: 40, content: 'Işık hızı ve çözeltiler' });

    const hits = await search(db, 'isik coz');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ kind: 'page', notebookId: nb, pageNumber: 1 });
    expect(hits[0].snippet).toContain('Işık');
  });

  it('finds handwriting OCR text and cover text, notebooks first', async () => {
    const nb = await createNotebook(db, cover('Biyoloji', 'hücre bölünmesi notları'));
    const [page] = await listPages(db, nb);
    await savePageDrawing(db, page.id, 'drawing-data', 'mitoz hücre evreleri');

    const hits = await search(db, 'hücre');
    expect(hits.map((h) => h.kind)).toEqual(['notebook', 'page']);
  });

  it('reindexes when a block changes and ignores empty / symbol-only queries', async () => {
    const nb = await createNotebook(db, cover('Tarih'));
    const [page] = await listPages(db, nb);
    const block = await addBlock(db, { pageId: page.id, type: 'text', x: 0, y: 0, w: 1, h: 1, content: 'Osmanlı' });
    await updateBlock(db, block.id, { content: 'Selçuklu' });

    expect(await search(db, 'osmanli')).toHaveLength(0);
    expect(await search(db, 'selcuk')).toHaveLength(1);
    expect(await search(db, '  "*()  ')).toEqual([]);
  });

  it('drops a deleted notebook from results', async () => {
    const nb = await createNotebook(db, cover('Silinecek'));
    await deleteNotebook(db, nb);
    expect(await search(db, 'silinecek')).toEqual([]);
  });
});

describe('merge', () => {
  it('appends source pages in order and deletes the sources', async () => {
    const a = await createNotebook(db, cover('A'));
    const b = await createNotebook(db, cover('B'));
    const c = await createNotebook(db, cover('C'));
    await appendPage(db, b);
    const bPages = (await listPages(db, b)).map((p) => p.id);
    const cPages = (await listPages(db, c)).map((p) => p.id);
    const [aFirst] = await listPages(db, a);

    await mergeNotebooks(db, a, [b, c]);

    const merged = await listPages(db, a);
    expect(merged.map((p) => p.id)).toEqual([aFirst.id, ...bPages, ...cPages]);
    expect(merged.map((p) => p.order_index)).toEqual([0, 1, 2, 3]);
    expect((await listNotebooks(db)).map((n) => n.id)).toEqual([a]);
  });

  it('keeps merged page text searchable under the target notebook', async () => {
    const a = await createNotebook(db, cover('Hedef'));
    const b = await createNotebook(db, cover('Kaynak'));
    const [bPage] = await listPages(db, b);
    await savePageDrawing(db, bPage.id, 'x', 'fotosentez');

    await mergeNotebooks(db, a, [b]);

    const hits = await search(db, 'fotosentez');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ notebookId: a, notebookTitle: 'Hedef', pageNumber: 2 });
  });

  it('moves a single page and closes the gap it leaves', async () => {
    const a = await createNotebook(db, cover('A'));
    const b = await createNotebook(db, cover('B'));
    await appendPage(db, a);
    await appendPage(db, a);
    const [, middle] = await listPages(db, a);

    await movePage(db, middle.id, b);

    expect((await listPages(db, a)).map((p) => p.order_index)).toEqual([0, 1]);
    const bPages = await listPages(db, b);
    expect(bPages[bPages.length - 1]).toMatchObject({ id: middle.id, order_index: 1 });
  });
});

describe('backup', () => {
  it('round-trips notebooks, pages, blocks and settings, with search rebuilt', async () => {
    const nb = await createNotebook(db, cover('Fizik', 'kuvvet'));
    const [page] = await listPages(db, nb);
    await addBlock(db, { pageId: page.id, type: 'text', x: 0, y: 0, w: 1, h: 1, content: 'Newton yasaları' });
    await setSetting(db, 'pens', [{ color: '#000' }]);

    const json = JSON.stringify({ ...(await exportSnapshot(db)), images: {} });
    const fresh = await createTestDb();
    await importSnapshot(fresh, parseSnapshot(json));

    expect((await listNotebooks(fresh)).map((n) => n.title)).toEqual(['Fizik']);
    expect(await search(fresh, 'newton')).toHaveLength(1);
    expect(await getSetting(fresh, 'pens', [])).toEqual([{ color: '#000' }]);
  });

  it('rejects files that are not backups', async () => {
    expect(() => parseSnapshot('{"a":1}')).toThrow('Defter yedeği değil');
    expect(() => parseSnapshot('not json')).toThrow('geçerli bir yedek değil');
  });
});
