import { indexNotebook, indexPage, removeNotebookIndex } from './search';
import {
  newId,
  type Block,
  type BlockType,
  type CustomSticker,
  type Db,
  type Notebook,
  type NotebookInput,
  type NotebookSummary,
  type Page,
  type PaperKind,
} from './types';

export async function listNotebooks(db: Db): Promise<NotebookSummary[]> {
  return db.getAllAsync<NotebookSummary>(
    `SELECT n.*, (SELECT COUNT(*) FROM pages p WHERE p.notebook_id = n.id AND p.deleted_at IS NULL) AS page_count
       FROM notebooks n WHERE n.deleted_at IS NULL ORDER BY n.updated_at DESC`,
    [],
  );
}

export async function getNotebook(db: Db, id: string): Promise<Notebook | null> {
  return db.getFirstAsync<Notebook>('SELECT * FROM notebooks WHERE id = ?', [id]);
}

export async function createNotebook(db: Db, input: NotebookInput): Promise<string> {
  const id = newId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO notebooks (id, title, cover_text, cover_color, cover_pattern, cover_image, cover_stickers, icon, tags, paper, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.title.trim() || 'Adsız defter',
        input.coverText.trim(),
        input.coverColor,
        input.coverPattern ?? null,
        input.coverImage ?? null,
        input.coverStickers?.length ? JSON.stringify(input.coverStickers) : null,
        input.icon ?? null,
        input.tags?.length ? JSON.stringify(input.tags) : null,
        input.paper ?? null,
        now,
        now,
      ],
    );
    await db.runAsync(
      'INSERT INTO pages (id, notebook_id, order_index, updated_at) VALUES (?, ?, 0, ?)',
      [newId(), id, now],
    );
    await indexNotebook(db, id);
  });
  return id;
}

export async function updateNotebook(db: Db, id: string, input: NotebookInput): Promise<void> {
  const cols: [string, string | number | null][] = [
    ['title', input.title.trim() || 'Adsız defter'],
    ['cover_text', input.coverText.trim()],
    ['cover_color', input.coverColor],
  ];
  if (input.coverPattern !== undefined) cols.push(['cover_pattern', input.coverPattern]);
  if (input.coverImage !== undefined) cols.push(['cover_image', input.coverImage]);
  if (input.coverStickers !== undefined)
    cols.push(['cover_stickers', input.coverStickers.length ? JSON.stringify(input.coverStickers) : null]);
  if (input.icon !== undefined) cols.push(['icon', input.icon]);
  if (input.tags !== undefined) cols.push(['tags', input.tags.length ? JSON.stringify(input.tags) : null]);
  if (input.paper !== undefined) cols.push(['paper', input.paper]);
  cols.push(['updated_at', Date.now()]);
  await db.withTransactionAsync(async () => {
    await db.runAsync(`UPDATE notebooks SET ${cols.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`, [
      ...cols.map(([, v]) => v),
      id,
    ]);
    await indexNotebook(db, id);
  });
}

// Permanently deletes a notebook. Returns the files (photos, audio, page
// backgrounds, cover photo) that belonged to it so the caller can delete them.
export async function deleteNotebook(db: Db, id: string): Promise<string[]> {
  const images = await db.getAllAsync<{ content: string }>(
    `SELECT b.content FROM blocks b JOIN pages p ON p.id = b.page_id
      WHERE p.notebook_id = ? AND b.type IN ('image', 'audio')
     UNION ALL
     SELECT background AS content FROM pages WHERE notebook_id = ? AND background IS NOT NULL`,
    [id, id],
  );
  const nb = await db.getFirstAsync<{ cover_image: string | null }>('SELECT cover_image FROM notebooks WHERE id = ?', [id]);
  await db.withTransactionAsync(async () => {
    await removeNotebookIndex(db, id);
    await db.runAsync('DELETE FROM notebooks WHERE id = ?', [id]);
  });
  const files = images.map((i) => i.content);
  if (nb?.cover_image) files.push(nb.cover_image);
  return files;
}

export async function touchNotebook(db: Db, id: string): Promise<void> {
  await db.runAsync('UPDATE notebooks SET updated_at = ? WHERE id = ?', [Date.now(), id]);
}

export async function listPages(db: Db, notebookId: string): Promise<Page[]> {
  return db.getAllAsync<Page>('SELECT * FROM pages WHERE notebook_id = ? AND deleted_at IS NULL ORDER BY order_index', [
    notebookId,
  ]);
}

async function nextPageIndex(db: Db, notebookId: string): Promise<number> {
  const max = await db.getFirstAsync<{ m: number | null }>(
    'SELECT MAX(order_index) AS m FROM pages WHERE notebook_id = ? AND deleted_at IS NULL',
    [notebookId],
  );
  return (max?.m ?? -1) + 1;
}

export async function appendPage(
  db: Db,
  notebookId: string,
  paper: PaperKind | null = null,
  paperColor: string | null = null,
  extra: { size?: string | null; background?: string | null } = {},
): Promise<Page> {
  const page: Page = {
    id: newId(),
    notebook_id: notebookId,
    order_index: await nextPageIndex(db, notebookId),
    drawing: null,
    ocr_text: '',
    paper,
    paper_color: paperColor,
    size: extra.size ?? null,
    background: extra.background ?? null,
    deleted_at: null,
    updated_at: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO pages (id, notebook_id, order_index, paper, paper_color, size, background, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [page.id, notebookId, page.order_index, paper, paperColor, page.size, page.background, page.updated_at],
  );
  await touchNotebook(db, notebookId);
  return page;
}

/** Permanently deletes a page. Returns its files (photos, audio, background) for deletion. */
export async function deletePage(db: Db, pageId: string): Promise<string[]> {
  const page = await db.getFirstAsync<{ notebook_id: string; order_index: number }>(
    'SELECT notebook_id, order_index FROM pages WHERE id = ?',
    [pageId],
  );
  if (!page) return [];
  const images = await db.getAllAsync<{ content: string }>(
    `SELECT content FROM blocks WHERE page_id = ? AND type IN ('image', 'audio')
     UNION ALL SELECT background AS content FROM pages WHERE id = ? AND background IS NOT NULL`,
    [pageId, pageId],
  );
  const wasLive = await db.getFirstAsync<{ d: number | null }>('SELECT deleted_at AS d FROM pages WHERE id = ?', [pageId]);
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM search_fts WHERE kind = 'page' AND page_id = ?", [pageId]);
    await db.runAsync('DELETE FROM pages WHERE id = ?', [pageId]);
    if (wasLive && wasLive.d === null) {
      await db.runAsync('UPDATE pages SET order_index = order_index - 1 WHERE notebook_id = ? AND order_index > ?', [
        page.notebook_id,
        page.order_index,
      ]);
    }
  });
  return images.map((i) => i.content);
}

export async function setPageSize(db: Db, pageId: string, size: string | null): Promise<void> {
  await db.runAsync('UPDATE pages SET size = ?, updated_at = ? WHERE id = ?', [size, Date.now(), pageId]);
}

export async function setPageBackground(db: Db, pageId: string, background: string | null): Promise<void> {
  await db.runAsync('UPDATE pages SET background = ?, updated_at = ? WHERE id = ?', [background, Date.now(), pageId]);
}

/** Moves a page to position `toIndex` (0-based) among the notebook's pages. */
export async function reorderPage(db: Db, pageId: string, toIndex: number): Promise<void> {
  const page = await db.getFirstAsync<{ notebook_id: string }>('SELECT notebook_id FROM pages WHERE id = ?', [pageId]);
  if (!page) return;
  const ids = (await listPages(db, page.notebook_id)).map((p) => p.id).filter((id) => id !== pageId);
  ids.splice(Math.max(0, Math.min(toIndex, ids.length)), 0, pageId);
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < ids.length; i++) {
      await db.runAsync('UPDATE pages SET order_index = ? WHERE id = ?', [i, ids[i]]);
    }
  });
  await touchNotebook(db, page.notebook_id);
}

/**
 * Copies a page (ink, paper, blocks) right after the original. `copyFile`
 * duplicates a photo/audio/background file and returns the new file name.
 */
export async function duplicatePage(db: Db, pageId: string, copyFile: (name: string) => Promise<string>): Promise<Page | null> {
  const src = await db.getFirstAsync<Page>('SELECT * FROM pages WHERE id = ?', [pageId]);
  if (!src) return null;
  const blocks = await listBlocks(db, pageId);
  const background = src.background ? await copyFile(src.background) : null;
  const copies: Block[] = [];
  for (const b of blocks) {
    const content = b.type === 'image' || b.type === 'audio' ? await copyFile(b.content) : b.content;
    copies.push({ ...b, id: newId(), content });
  }
  const page: Page = { ...src, id: newId(), order_index: src.order_index + 1, background, updated_at: Date.now() };
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE pages SET order_index = order_index + 1 WHERE notebook_id = ? AND order_index > ? AND deleted_at IS NULL',
      [src.notebook_id, src.order_index],
    );
    await db.runAsync(
      `INSERT INTO pages (id, notebook_id, order_index, drawing, ocr_text, paper, paper_color, size, background, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [page.id, page.notebook_id, page.order_index, page.drawing, page.ocr_text, page.paper, page.paper_color, page.size, page.background, page.updated_at],
    );
    for (const b of copies) {
      await insertBlock(db, { ...b, page_id: page.id });
    }
    await indexPage(db, page.id);
  });
  await touchNotebook(db, page.notebook_id);
  return page;
}

// MARK: Trash

/** Moves a notebook to the trash (hidden everywhere, restorable for 30 days). */
export async function trashNotebook(db: Db, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE notebooks SET deleted_at = ? WHERE id = ?', [Date.now(), id]);
    await removeNotebookIndex(db, id);
  });
}

export async function restoreNotebook(db: Db, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE notebooks SET deleted_at = NULL, updated_at = ? WHERE id = ?', [Date.now(), id]);
    await indexNotebook(db, id);
    const pages = await db.getAllAsync<{ id: string }>('SELECT id FROM pages WHERE notebook_id = ? AND deleted_at IS NULL', [id]);
    for (const p of pages) await indexPage(db, p.id);
  });
}

/** Moves a page to the trash and closes the gap it leaves. */
export async function trashPage(db: Db, pageId: string): Promise<void> {
  const page = await db.getFirstAsync<{ notebook_id: string; order_index: number }>(
    'SELECT notebook_id, order_index FROM pages WHERE id = ? AND deleted_at IS NULL',
    [pageId],
  );
  if (!page) return;
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM search_fts WHERE kind = 'page' AND page_id = ?", [pageId]);
    await db.runAsync('UPDATE pages SET deleted_at = ?, order_index = -1 WHERE id = ?', [Date.now(), pageId]);
    await db.runAsync(
      'UPDATE pages SET order_index = order_index - 1 WHERE notebook_id = ? AND order_index > ? AND deleted_at IS NULL',
      [page.notebook_id, page.order_index],
    );
  });
}

/** Puts a trashed page back at the end of its notebook (restoring the notebook too if needed). */
export async function restorePage(db: Db, pageId: string): Promise<void> {
  const page = await db.getFirstAsync<{ notebook_id: string }>('SELECT notebook_id FROM pages WHERE id = ?', [pageId]);
  if (!page) return;
  const nb = await db.getFirstAsync<{ deleted_at: number | null }>('SELECT deleted_at FROM notebooks WHERE id = ?', [
    page.notebook_id,
  ]);
  if (nb?.deleted_at) await restoreNotebook(db, page.notebook_id);
  const index = await nextPageIndex(db, page.notebook_id);
  await db.runAsync('UPDATE pages SET deleted_at = NULL, order_index = ?, updated_at = ? WHERE id = ?', [index, Date.now(), pageId]);
  await indexPage(db, pageId);
  await touchNotebook(db, page.notebook_id);
}

export type TrashItem =
  | { kind: 'notebook'; id: string; title: string; deletedAt: number; pageCount: number }
  | { kind: 'page'; id: string; notebookId: string; notebookTitle: string; deletedAt: number; preview: string };

export async function listTrash(db: Db): Promise<TrashItem[]> {
  const notebooks = await db.getAllAsync<{ id: string; title: string; deleted_at: number; n: number }>(
    `SELECT id, title, deleted_at, (SELECT COUNT(*) FROM pages p WHERE p.notebook_id = notebooks.id) AS n
       FROM notebooks WHERE deleted_at IS NOT NULL`,
    [],
  );
  const pages = await db.getAllAsync<{ id: string; notebook_id: string; title: string; deleted_at: number; ocr_text: string }>(
    `SELECT p.id, p.notebook_id, n.title, p.deleted_at, p.ocr_text
       FROM pages p JOIN notebooks n ON n.id = p.notebook_id
      WHERE p.deleted_at IS NOT NULL AND n.deleted_at IS NULL`,
    [],
  );
  const items: TrashItem[] = [
    ...notebooks.map((n) => ({ kind: 'notebook' as const, id: n.id, title: n.title, deletedAt: n.deleted_at, pageCount: n.n })),
    ...pages.map((p) => ({
      kind: 'page' as const,
      id: p.id,
      notebookId: p.notebook_id,
      notebookTitle: p.title,
      deletedAt: p.deleted_at,
      preview: p.ocr_text.slice(0, 80),
    })),
  ];
  return items.sort((a, b) => b.deletedAt - a.deletedAt);
}

/** Permanently removes trash older than `maxAgeMs` (all of it with 0). Returns files to delete. */
export async function purgeTrash(db: Db, maxAgeMs: number): Promise<string[]> {
  const cutoff = Date.now() - maxAgeMs;
  const files: string[] = [];
  const nbs = await db.getAllAsync<{ id: string }>('SELECT id FROM notebooks WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff]);
  for (const n of nbs) files.push(...(await deleteNotebook(db, n.id)));
  const pages = await db.getAllAsync<{ id: string }>('SELECT id FROM pages WHERE deleted_at IS NOT NULL AND deleted_at <= ?', [cutoff]);
  for (const p of pages) files.push(...(await deletePage(db, p.id)));
  return files;
}

// MARK: Lock

export async function setNotebookLocked(db: Db, id: string, locked: boolean): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE notebooks SET locked = ? WHERE id = ?', [locked ? 1 : 0, id]);
  });
}

export async function setPagePaper(db: Db, pageId: string, paper: PaperKind | null, color: string | null): Promise<void> {
  await db.runAsync('UPDATE pages SET paper = ?, paper_color = ?, updated_at = ? WHERE id = ?', [paper, color, Date.now(), pageId]);
}

/** Makes `paper` the notebook default and resets every page to it (with one color). */
export async function setNotebookPaper(db: Db, notebookId: string, paper: PaperKind, color: string | null): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE notebooks SET paper = ?, updated_at = ? WHERE id = ?', [paper, Date.now(), notebookId]);
    await db.runAsync('UPDATE pages SET paper = NULL, paper_color = ? WHERE notebook_id = ?', [color, notebookId]);
  });
}

export async function savePageDrawing(db: Db, pageId: string, drawing: string, ocrText: string): Promise<void> {
  await db.runAsync('UPDATE pages SET drawing = ?, ocr_text = ?, updated_at = ? WHERE id = ?', [
    drawing,
    ocrText,
    Date.now(),
    pageId,
  ]);
  await indexPage(db, pageId);
}

export async function listBlocks(db: Db, pageId: string): Promise<Block[]> {
  // Stacking order: z first, then insertion order (later stickers sit on top).
  return db.getAllAsync<Block>('SELECT * FROM blocks WHERE page_id = ? ORDER BY z, rowid', [pageId]);
}

async function insertBlock(db: Db, b: Block): Promise<void> {
  await db.runAsync(
    'INSERT INTO blocks (id, page_id, type, x, y, w, h, content, ocr_text, rotation, style, locked, z) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [b.id, b.page_id, b.type, b.x, b.y, b.w, b.h, b.content, b.ocr_text, b.rotation, b.style, b.locked, b.z],
  );
}

/** Brings a block to the front (`front`) or sends it behind everything else. */
export async function restackBlock(db: Db, id: string, front: boolean): Promise<number> {
  const block = await db.getFirstAsync<{ page_id: string }>('SELECT page_id FROM blocks WHERE id = ?', [id]);
  if (!block) return 0;
  const row = await db.getFirstAsync<{ lo: number | null; hi: number | null }>(
    'SELECT MIN(z) AS lo, MAX(z) AS hi FROM blocks WHERE page_id = ?',
    [block.page_id],
  );
  const z = front ? (row?.hi ?? 0) + 1 : (row?.lo ?? 0) - 1;
  await db.runAsync('UPDATE blocks SET z = ? WHERE id = ?', [z, id]);
  return z;
}

export async function setPageBlocksLocked(db: Db, pageId: string, locked: boolean): Promise<void> {
  await db.runAsync('UPDATE blocks SET locked = ? WHERE page_id = ?', [locked ? 1 : 0, pageId]);
}

export async function addBlock(
  db: Db,
  input: {
    pageId: string;
    type: BlockType;
    x: number;
    y: number;
    w: number;
    h: number;
    content: string;
    ocrText?: string;
    rotation?: number;
    style?: string | null;
  },
): Promise<Block> {
  const top = await db.getFirstAsync<{ hi: number | null }>('SELECT MAX(z) AS hi FROM blocks WHERE page_id = ?', [input.pageId]);
  const block: Block = {
    id: newId(),
    page_id: input.pageId,
    type: input.type,
    x: input.x,
    y: input.y,
    w: input.w,
    h: input.h,
    content: input.content,
    ocr_text: input.ocrText ?? '',
    rotation: input.rotation ?? 0,
    style: input.style ?? null,
    locked: 0,
    z: (top?.hi ?? 0) + 1,
  };
  await insertBlock(db, block);
  await indexPage(db, input.pageId);
  return block;
}

export async function updateBlock(
  db: Db,
  id: string,
  patch: Partial<Pick<Block, 'x' | 'y' | 'w' | 'h' | 'content' | 'ocr_text' | 'rotation' | 'style' | 'locked' | 'z'>>,
): Promise<void> {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (keys.length === 0) return;
  const block = await db.getFirstAsync<{ page_id: string }>('SELECT page_id FROM blocks WHERE id = ?', [id]);
  if (!block) return;
  await db.runAsync(`UPDATE blocks SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [
    ...keys.map((k) => patch[k] as string | number | null),
    id,
  ]);
  if (keys.includes('content') || keys.includes('ocr_text')) await indexPage(db, block.page_id);
}

export async function deleteBlock(db: Db, id: string): Promise<void> {
  const block = await db.getFirstAsync<{ page_id: string }>('SELECT page_id FROM blocks WHERE id = ?', [id]);
  if (!block) return;
  await db.runAsync('DELETE FROM blocks WHERE id = ?', [id]);
  await indexPage(db, block.page_id);
}

export async function listCustomStickers(db: Db): Promise<CustomSticker[]> {
  return db.getAllAsync<CustomSticker>('SELECT * FROM custom_stickers ORDER BY created_at DESC', []);
}

export async function addCustomSticker(db: Db, file: string): Promise<CustomSticker> {
  const sticker: CustomSticker = { id: newId(), file, created_at: Date.now() };
  await db.runAsync('INSERT INTO custom_stickers (id, file, created_at) VALUES (?, ?, ?)', [sticker.id, file, sticker.created_at]);
  return sticker;
}

/** Removes a custom sticker from the picker. Returns its file only if no page or cover still uses it. */
export async function deleteCustomSticker(db: Db, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ file: string }>('SELECT file FROM custom_stickers WHERE id = ?', [id]);
  if (!row) return null;
  await db.runAsync('DELETE FROM custom_stickers WHERE id = ?', [id]);
  const ref = `custom:${row.file}`;
  const used = await db.getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM blocks WHERE type = 'sticker' AND content = ?)
          + (SELECT COUNT(*) FROM notebooks WHERE cover_stickers LIKE ?) AS n`,
    [ref, `%${ref}%`],
  );
  return used && used.n > 0 ? null : row.file;
}
