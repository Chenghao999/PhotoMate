// 图库数据库 Schema（v1）
// 与 DEVELOPMENT.md 中的 Schema 保持一致，并补充缩略图/文件 mtime 字段
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS photos (
  id             TEXT PRIMARY KEY,
  path           TEXT NOT NULL UNIQUE,
  filename       TEXT NOT NULL,
  width          INTEGER,
  height         INTEGER,
  size           INTEGER,        -- bytes
  taken_at       TEXT,           -- EXIF 拍摄时间（ISO 字符串）
  imported_at    TEXT NOT NULL,
  rating         INTEGER DEFAULT 0,
  is_deleted     INTEGER DEFAULT 0,
  thumbnail_path TEXT,           -- 缩略图缓存路径（sharp 生成）
  file_mtime     INTEGER         -- 文件修改时间（ms），用于跳过未变更文件
);

CREATE TABLE IF NOT EXISTS albums (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS album_photos (
  album_id TEXT,
  photo_id TEXT,
  PRIMARY KEY (album_id, photo_id)
);

CREATE TABLE IF NOT EXISTS tags (
  photo_id TEXT,
  tag      TEXT,
  PRIMARY KEY (photo_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_photos_taken_at ON photos (taken_at);
CREATE INDEX IF NOT EXISTS idx_photos_deleted ON photos (is_deleted);
`
