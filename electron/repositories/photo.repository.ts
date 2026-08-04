import type Database from 'better-sqlite3'
import { getDb } from '../infra/db'

// photos 表的行结构（snake_case，与 schema 一致）
export interface PhotoRow {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  taken_at: string | null
  imported_at: string
  rating: number
  is_deleted: number
  thumbnail_path: string | null
  file_mtime: number | null
}

const UPSERT_SQL = `
  INSERT INTO photos
    (id, path, filename, width, height, size, taken_at, imported_at, rating, is_deleted, thumbnail_path, file_mtime)
  VALUES
    (@id, @path, @filename, @width, @height, @size, @taken_at, @imported_at, @rating, @is_deleted, @thumbnail_path, @file_mtime)
  ON CONFLICT(path) DO UPDATE SET
    filename = excluded.filename,
    width = excluded.width,
    height = excluded.height,
    size = excluded.size,
    taken_at = excluded.taken_at,
    thumbnail_path = excluded.thumbnail_path,
    file_mtime = excluded.file_mtime
`

export class PhotoRepository {
  constructor(private readonly db: Database.Database = getDb()) {}

  findByPath(path: string): PhotoRow | undefined {
    return this.db.prepare('SELECT * FROM photos WHERE path = ?').get(path) as
      | PhotoRow
      | undefined
  }

  upsert(row: PhotoRow): void {
    this.db.prepare(UPSERT_SQL).run(row)
  }

  listActive(): PhotoRow[] {
    return this.db
      .prepare(
        'SELECT * FROM photos WHERE is_deleted = 0 ORDER BY COALESCE(taken_at, imported_at) DESC'
      )
      .all() as PhotoRow[]
  }
}
