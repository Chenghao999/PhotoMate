import Database from 'better-sqlite3'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { SCHEMA_SQL } from './schema'

// 数据目录：默认 ~/.photomate/（与开发文档约定一致），可用 PHOTOMATE_DIR 覆盖
export const PHOTOMATE_DIR = process.env.PHOTOMATE_DIR ?? path.join(os.homedir(), '.photomate')
export const CACHE_DIR = path.join(PHOTOMATE_DIR, 'cache')

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!db) {
    fs.mkdirSync(CACHE_DIR, { recursive: true })
    db = new Database(path.join(PHOTOMATE_DIR, 'photomate.db'))
    db.pragma('journal_mode = WAL')
    db.exec(SCHEMA_SQL)
  }
  return db
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
