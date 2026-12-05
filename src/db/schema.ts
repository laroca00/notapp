import type { Db } from './types';

const MIGRATIONS: string[] = [
  `
  CREATE TABLE notebooks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    cover_text TEXT NOT NULL DEFAULT '',
    cover_color TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE pages (
    id TEXT PRIMARY KEY NOT NULL,
    notebook_id TEXT NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    drawing TEXT,
    ocr_text TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX pages_notebook ON pages(notebook_id, order_index);
  CREATE TABLE blocks (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('text', 'image')),
    x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    ocr_text TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX blocks_page ON blocks(page_id);
  -- folded: Turkish-folded text that is matched; original: shown in results.
  CREATE VIRTUAL TABLE search_fts USING fts5(
    kind UNINDEXED, notebook_id UNINDEXED, page_id UNINDEXED, original UNINDEXED, folded,
    tokenize = 'unicode61 remove_diacritics 2'
  );
  `,
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
  // v3: personalization — stickers, washi tape, block rotation/style, cover
  // patterns/photos/icons/tags, paper types. The blocks table is rebuilt because
  // its CHECK constraint only allowed 'text' and 'image'.
  `
  ALTER TABLE notebooks ADD COLUMN cover_pattern TEXT;
  ALTER TABLE notebooks ADD COLUMN cover_image TEXT;
  ALTER TABLE notebooks ADD COLUMN cover_stickers TEXT;
  ALTER TABLE notebooks ADD COLUMN icon TEXT;
  ALTER TABLE notebooks ADD COLUMN tags TEXT;
  ALTER TABLE notebooks ADD COLUMN paper TEXT;
  ALTER TABLE pages ADD COLUMN paper TEXT;
  ALTER TABLE pages ADD COLUMN paper_color TEXT;
  CREATE TABLE blocks_v3 (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('text', 'image', 'sticker', 'tape')),
    x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    ocr_text TEXT NOT NULL DEFAULT '',
    rotation REAL NOT NULL DEFAULT 0,
    style TEXT
  );
  INSERT INTO blocks_v3 (id, page_id, type, x, y, w, h, content, ocr_text)
    SELECT id, page_id, type, x, y, w, h, content, ocr_text FROM blocks;
  DROP TABLE blocks;
  ALTER TABLE blocks_v3 RENAME TO blocks;
  CREATE INDEX blocks_page ON blocks(page_id);
  CREATE TABLE custom_stickers (
    id TEXT PRIMARY KEY NOT NULL,
    file TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // v4: shapes, audio notes, locked blocks and stacking order, page sizes and
  // backgrounds (imported PDFs), locked notebooks, and the trash.
  `
  ALTER TABLE notebooks ADD COLUMN locked INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE notebooks ADD COLUMN deleted_at INTEGER;
  ALTER TABLE pages ADD COLUMN size TEXT;
  ALTER TABLE pages ADD COLUMN background TEXT;
  ALTER TABLE pages ADD COLUMN deleted_at INTEGER;
  CREATE TABLE blocks_v4 (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('text', 'image', 'sticker', 'tape', 'shape', 'audio')),
    x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    ocr_text TEXT NOT NULL DEFAULT '',
    rotation REAL NOT NULL DEFAULT 0,
    style TEXT,
    locked INTEGER NOT NULL DEFAULT 0,
    z REAL NOT NULL DEFAULT 0
  );
  INSERT INTO blocks_v4 (id, page_id, type, x, y, w, h, content, ocr_text, rotation, style)
    SELECT id, page_id, type, x, y, w, h, content, ocr_text, rotation, style FROM blocks ORDER BY rowid;
  DROP TABLE blocks;
  ALTER TABLE blocks_v4 RENAME TO blocks;
  CREATE INDEX blocks_page ON blocks(page_id);
  `,
];

/** Brings the schema up to `upTo` (default: latest). Tests pass a lower value to simulate old installs. */
export async function migrate(db: Db, upTo = MIGRATIONS.length): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  let version = row?.user_version ?? 0;
  while (version < upTo) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}
