/** @jest-environment node */
import { exportSnapshot, importSnapshot, parseSnapshot, snapshotFiles } from './backup';
import { getSetting, setSetting } from './settings';
import { mergeNotebooks, movePage } from './merge';
import {
  addBlock,
  addCustomSticker,
  appendPage,
  createNotebook,
  deleteCustomSticker,
  deleteNotebook,
  deletePage,
  getNotebook,
  listBlocks,
  listCustomStickers,
  listNotebooks,
  listPages,
  savePageDrawing,
  setPagePaper,
  updateBlock,
  updateNotebook,
} from './notebooks';
import { migrate } from './schema';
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

describe('schema v3', () => {
  it('upgrades an existing v2 database without losing pages or blocks', async () => {
    const old = await createTestDb(2);
    await old.runAsync("INSERT INTO notebooks (id, title, cover_text, cover_color, created_at, updated_at) VALUES ('n', 'Eski', '', '#333', 1, 1)", []);
    await old.runAsync("INSERT INTO pages (id, notebook_id, order_index, updated_at) VALUES ('p', 'n', 0, 1)", []);
    await old.runAsync("INSERT INTO blocks (id, page_id, type, x, y, w, h, content) VALUES ('b', 'p', 'text', 1, 2, 3, 4, 'yazı')", []);

    await migrate(old);

    const [b] = await listBlocks(old, 'p');
    expect(b).toMatchObject({ id: 'b', type: 'text', content: 'yazı', rotation: 0, style: null });
    const nb = await getNotebook(old, 'n');
    expect(nb).toMatchObject({ title: 'Eski', paper: null, cover_pattern: null });
    const sticker = await addBlock(old, { pageId: 'p', type: 'sticker', x: 0, y: 0, w: 60, h: 60, content: 'love:heart' });
    expect(sticker.type).toBe('sticker');
    // Deleting the page still cascades to the rebuilt blocks table.
    await deletePage(old, 'p');
    expect(await listBlocks(old, 'p')).toEqual([]);
  });

  it('updates block rotation and style, and notebook fields only when given', async () => {
    const nb = await createNotebook(db, { ...cover('A'), icon: 'star.fill', tags: ['Okul'] });
    const [page] = await listPages(db, nb);
    const block = await addBlock(db, { pageId: page.id, type: 'image', x: 0, y: 0, w: 1, h: 1, content: 'a.jpg' });
    await updateBlock(db, block.id, { rotation: 15, style: '{"frame":"polaroid"}' });
    expect((await listBlocks(db, page.id))[0]).toMatchObject({ rotation: 15, style: '{"frame":"polaroid"}' });

    await updateNotebook(db, nb, cover('B'));
    expect(await getNotebook(db, nb)).toMatchObject({ title: 'B', icon: 'star.fill', tags: '["Okul"]' });
    await updateNotebook(db, nb, { ...cover('B'), icon: null, tags: [] });
    expect(await getNotebook(db, nb)).toMatchObject({ icon: null, tags: null });
  });

  it('keeps a custom sticker file while a page still uses it', async () => {
    const nb = await createNotebook(db, cover('A'));
    const [page] = await listPages(db, nb);
    const used = await addCustomSticker(db, 'used.png');
    const unused = await addCustomSticker(db, 'unused.png');
    await addBlock(db, { pageId: page.id, type: 'sticker', x: 0, y: 0, w: 1, h: 1, content: 'custom:used.png' });

    expect(await deleteCustomSticker(db, used.id)).toBeNull();
    expect(await deleteCustomSticker(db, unused.id)).toBe('unused.png');
    expect(await listCustomStickers(db)).toEqual([]);
  });

  it('returns the cover photo with the files of a deleted notebook', async () => {
    const nb = await createNotebook(db, { ...cover('A'), coverImage: 'kapak.jpg' });
    expect(await deleteNotebook(db, nb)).toEqual(['kapak.jpg']);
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

  it('round-trips personalization: stickers, tape, rotation, cover, paper, custom stickers', async () => {
    const nb = await createNotebook(db, {
      ...cover('Günlük'),
      coverPattern: 'floral',
      coverImage: 'cover.jpg',
      coverStickers: [{ sticker: 'custom:cat.png', x: 0.5, y: 0.5, size: 0.3, rotation: 10 }],
      icon: 'heart.fill',
      tags: ['Günlük'],
      paper: 'dot',
    });
    const [page] = await listPages(db, nb);
    await setPagePaper(db, page.id, 'grid', '#fde2e4');
    await addBlock(db, { pageId: page.id, type: 'sticker', x: 1, y: 2, w: 80, h: 80, content: 'love:heart', rotation: -12 });
    await addBlock(db, { pageId: page.id, type: 'tape', x: 0, y: 0, w: 200, h: 30, content: 'dots', style: '{"color":"#ffc"}' });
    await addBlock(db, { pageId: page.id, type: 'sticker', x: 0, y: 0, w: 80, h: 80, content: 'custom:me.png' });
    await addBlock(db, { pageId: page.id, type: 'image', x: 0, y: 0, w: 80, h: 80, content: 'photo.jpg' });
    await addCustomSticker(db, 'me.png');

    const base = await exportSnapshot(db);
    expect(snapshotFiles(base).sort()).toEqual(['cat.png', 'cover.jpg', 'me.png', 'photo.jpg']);

    const fresh = await createTestDb();
    await importSnapshot(fresh, parseSnapshot(JSON.stringify({ ...base, images: {} })));
    const [restored] = await listNotebooks(fresh);
    expect(restored).toMatchObject({ cover_pattern: 'floral', icon: 'heart.fill', paper: 'dot', tags: '["Günlük"]' });
    const [restoredPage] = await listPages(fresh, nb);
    expect(restoredPage).toMatchObject({ paper: 'grid', paper_color: '#fde2e4' });
    const blocks = await listBlocks(fresh, page.id);
    expect(blocks.find((b) => b.type === 'sticker' && b.content === 'love:heart')?.rotation).toBe(-12);
    expect(blocks.find((b) => b.type === 'tape')?.style).toBe('{"color":"#ffc"}');
    expect((await listCustomStickers(fresh)).map((s) => s.file)).toEqual(['me.png']);
  });

  it('restores a version 1 backup that has no personalization fields', async () => {
    const v1 = {
      format: 'defter-backup',
      version: 1,
      createdAt: 0,
      notebooks: [{ id: 'n1', title: 'Eski', cover_text: '', cover_color: '#333', created_at: 1, updated_at: 1 }],
      pages: [{ id: 'p1', notebook_id: 'n1', order_index: 0, drawing: null, ocr_text: '', updated_at: 1 }],
      blocks: [{ id: 'b1', page_id: 'p1', type: 'text', x: 0, y: 0, w: 1, h: 1, content: 'merhaba', ocr_text: '' }],
      settings: [],
      images: {},
    };
    await importSnapshot(db, parseSnapshot(JSON.stringify(v1)));
    const [b] = await listBlocks(db, 'p1');
    expect(b).toMatchObject({ content: 'merhaba', rotation: 0, style: null });
    expect(await search(db, 'merhaba')).toHaveLength(1);
  });

  it('rejects files that are not backups', async () => {
    expect(() => parseSnapshot('{"a":1}')).toThrow('Defter yedeği değil');
    expect(() => parseSnapshot('not json')).toThrow('geçerli bir yedek değil');
  });
});
