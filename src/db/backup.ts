import { indexNotebook, indexPage } from './search';
import type { Block, CustomSticker, Db, Notebook, Page } from './types';

export const BACKUP_FORMAT = 'defter-backup';
export const BACKUP_VERSION = 3;

export type Snapshot = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: number;
  notebooks: Notebook[];
  pages: Page[];
  blocks: Block[];
  customStickers: CustomSticker[];
  settings: { key: string; value: string }[];
  /** image file name → base64 contents */
  images: Record<string, string>;
};

export const CUSTOM_STICKER_PREFIX = 'custom:';

export async function exportSnapshot(db: Db): Promise<Omit<Snapshot, 'images'>> {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    notebooks: await db.getAllAsync<Notebook>('SELECT * FROM notebooks', []),
    pages: await db.getAllAsync<Page>('SELECT * FROM pages', []),
    blocks: await db.getAllAsync<Block>('SELECT * FROM blocks', []),
    customStickers: await db.getAllAsync<CustomSticker>('SELECT * FROM custom_stickers', []),
    settings: await db.getAllAsync<{ key: string; value: string }>('SELECT * FROM settings', []),
  };
}

/** Every image file the snapshot refers to: photos, cover photos, custom stickers. */
export function snapshotFiles(snap: Omit<Snapshot, 'images'>): string[] {
  const files = new Set<string>();
  for (const b of snap.blocks) {
    if (b.type === 'image' || b.type === 'audio') files.add(b.content);
    if (b.type === 'sticker' && b.content.startsWith(CUSTOM_STICKER_PREFIX)) files.add(b.content.slice(CUSTOM_STICKER_PREFIX.length));
  }
  for (const p of snap.pages) {
    if (p.background) files.add(p.background);
  }
  for (const n of snap.notebooks) {
    if (n.cover_image) files.add(n.cover_image);
    for (const s of n.cover_stickers ? (JSON.parse(n.cover_stickers) as { sticker: string }[]) : []) {
      if (s.sticker.startsWith(CUSTOM_STICKER_PREFIX)) files.add(s.sticker.slice(CUSTOM_STICKER_PREFIX.length));
    }
  }
  for (const s of snap.customStickers) files.add(s.file);
  files.delete('');
  return [...files];
}

export function parseSnapshot(json: string): Snapshot {
  let data: Partial<Snapshot>;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Dosya okunamadı: geçerli bir yedek değil.');
  }
  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.notebooks) || !Array.isArray(data.pages)) {
    throw new Error('Bu dosya bir Defter yedeği değil.');
  }
  if ((data.version ?? 0) > BACKUP_VERSION) {
    throw new Error('Bu yedek uygulamanın daha yeni bir sürümüyle alınmış.');
  }
  return {
    format: BACKUP_FORMAT,
    version: data.version ?? BACKUP_VERSION,
    createdAt: data.createdAt ?? 0,
    notebooks: data.notebooks,
    pages: data.pages,
    blocks: data.blocks ?? [],
    customStickers: data.customStickers ?? [],
    settings: data.settings ?? [],
    images: data.images ?? {},
  };
}

/**
 * Replaces everything in the database with the snapshot and rebuilds the search
 * index. Older backups lack newer columns (personalization, lock, trash, page
 * size, shapes); they get defaults.
 */
export async function importSnapshot(db: Db, snap: Snapshot): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync(
      'DELETE FROM search_fts; DELETE FROM blocks; DELETE FROM pages; DELETE FROM notebooks; DELETE FROM custom_stickers; DELETE FROM settings;',
    );
    for (const n of snap.notebooks) {
      await db.runAsync(
        `INSERT INTO notebooks (id, title, cover_text, cover_color, cover_pattern, cover_image, cover_stickers, icon, tags, paper, locked, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          n.id,
          n.title,
          n.cover_text,
          n.cover_color,
          n.cover_pattern ?? null,
          n.cover_image ?? null,
          n.cover_stickers ?? null,
          n.icon ?? null,
          n.tags ?? null,
          n.paper ?? null,
          n.locked ?? 0,
          n.deleted_at ?? null,
          n.created_at,
          n.updated_at,
        ],
      );
    }
    for (const p of snap.pages) {
      await db.runAsync(
        `INSERT INTO pages (id, notebook_id, order_index, drawing, ocr_text, paper, paper_color, size, background, deleted_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.notebook_id,
          p.order_index,
          p.drawing,
          p.ocr_text,
          p.paper ?? null,
          p.paper_color ?? null,
          p.size ?? null,
          p.background ?? null,
          p.deleted_at ?? null,
          p.updated_at,
        ],
      );
    }
    for (const b of snap.blocks) {
      await db.runAsync(
        'INSERT INTO blocks (id, page_id, type, x, y, w, h, content, ocr_text, rotation, style, locked, z) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [b.id, b.page_id, b.type, b.x, b.y, b.w, b.h, b.content, b.ocr_text, b.rotation ?? 0, b.style ?? null, b.locked ?? 0, b.z ?? 0],
      );
    }
    for (const s of snap.customStickers) {
      await db.runAsync('INSERT INTO custom_stickers (id, file, created_at) VALUES (?, ?, ?)', [s.id, s.file, s.created_at]);
    }
    for (const s of snap.settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
    }
    for (const n of snap.notebooks) if (!n.deleted_at) await indexNotebook(db, n.id);
    for (const p of snap.pages) if (!p.deleted_at) await indexPage(db, p.id);
  });
}
