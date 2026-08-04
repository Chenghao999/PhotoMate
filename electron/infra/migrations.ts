import type Database from 'better-sqlite3'
import { SCHEMA_SQL } from './schema'

export interface Migration {
  version: number
  name: string
  up: (db: Database.Database) => void
}

// v1 与重构前的 SCHEMA_SQL 完全等价：已有数据库直接可用
export const MIGRATIONS: Migration[] = [
  { version: 1, name: 'initial schema', up: (db) => db.exec(SCHEMA_SQL) }
]

export function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version    INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)

  const applied = new Set(
    (db.prepare('SELECT version FROM schema_version').all() as Array<{ version: number }>).map(
      (row) => row.version
    )
  )

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue
    db.transaction(() => {
      migration.up(db)
      db.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        new Date().toISOString()
      )
    })()
  }
}
