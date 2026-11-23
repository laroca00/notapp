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
    `SELECT n.*, (SELECT COUNT(*) FROM pages p WHERE p.notebook_id = n.id) AS page_count
       FROM notebooks n ORDER BY n.updated_at DESC`,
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

// Returns image file names that belonged to the notebook so the caller can delete them.
export async function deleteNotebook(db: Db, id: string): Promise<string[]> {
  const images = await db.getAllAsync<{ content: string }>(
    `SELECT b.content FROM blocks b JOIN pages p ON p.id = b.page_id
      WHERE p.notebook_id = ? AND b.type = 'image'`,
    [id],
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
  return db.getAllAsync<Page>('SELECT * FROM pages WHERE notebook_id = ? ORDER BY order_index', [notebookId]);
}

export async function appendPage(
  db: Db,
  notebookId: string,
  paper: PaperKind | null = null,
  paperColor: string | null = null,
): Promise<Page> {
  const max = await db.getFirstAsync<{ m: number | null }>(
    'SELECT MAX(order_index) AS m FROM pages WHERE notebook_id = ?',
    [notebookId],
  );
  const page: Page = {
    id: newId(),
    notebook_id: notebookId,
    order_index: (max?.m ?? -1) + 1,
    drawing: null,
    ocr_text: '',
    paper,
    paper_color: paperColor,
    updated_at: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO pages (id, notebook_id, order_index, paper, paper_color, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [page.id, notebookId, page.order_index, paper, paperColor, page.updated_at],
  );
  await touchNotebook(db, notebookId);
  return page;
}

export async function deletePage(db: Db, pageId: string): Promise<string[]> {
  const page = await db.getFirstAsync<{ notebook_id: string; order_index: number }>(
    'SELECT notebook_id, order_index FROM pages WHERE id = ?',
    [pageId],
  );
  if (!page) return [];
  const images = await db.getAllAsync<{ content: string }>(
    "SELECT content FROM blocks WHERE page_id = ? AND type = 'image'",
    [pageId],
  );
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM search_fts WHERE kind = 'page' AND page_id = ?", [pageId]);
    await db.runAsync('DELETE FROM pages WHERE id = ?', [pageId]);
    await db.runAsync('UPDATE pages SET order_index = order_index - 1 WHERE notebook_id = ? AND order_index > ?', [
      page.notebook_id,
      page.order_index,
    ]);
  });
  return images.map((i) => i.content);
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
  // Insertion order = stacking order: later stickers sit on top of earlier ones.
  return db.getAllAsync<Block>('SELECT * FROM blocks WHERE page_id = ? ORDER BY rowid', [pageId]);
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
  };
  await db.runAsync(
    'INSERT INTO blocks (id, page_id, type, x, y, w, h, content, ocr_text, rotation, style) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [block.id, block.page_id, block.type, block.x, block.y, block.w, block.h, block.content, block.ocr_text, block.rotation, block.style],
  );
  await indexPage(db, input.pageId);
  return block;
}

export async function updateBlock(
  db: Db,
  id: string,
  patch: Partial<Pick<Block, 'x' | 'y' | 'w' | 'h' | 'content' | 'ocr_text' | 'rotation' | 'style'>>,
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
