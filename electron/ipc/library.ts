import { ipcMain, dialog, type IpcMainInvokeEvent } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { createHash } from 'crypto'
import exifr from 'exifr'
import sharp from 'sharp'
import { getDb, CACHE_DIR } from '../db/db'

const IMAGE_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.heic',
  '.heif',
  '.tiff',
  '.tif',
  '.webp',
  '.avif'
])

const THUMB_SIZE = 200
const BATCH = 8

interface WalkedFile {
  path: string
  size: number
  mtimeMs: number
}

export interface Photo {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  takenAt: string | null
  importedAt: string
  rating: number
  thumbnailPath: string | null
}

interface PhotoRow {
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

export interface ScanSummary {
  folder: string
  total: number
  added: number
  updated: number
}

function walkDir(dir: string, out: WalkedFile[] = []): WalkedFile[] {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walkDir(fullPath, out)
      } else if (entry.isFile() && IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())) {
        try {
          const st = fs.statSync(fullPath)
          out.push({ path: fullPath, size: st.size, mtimeMs: st.mtimeMs })
        } catch {
          // 忽略无法访问的文件
        }
      }
    }
  } catch {
    // 忽略无法读取的目录
  }
  return out
}

function thumbKey(filePath: string, mtimeMs: number, size: number): string {
  return createHash('md5').update(`${filePath}|${mtimeMs}|${size}`).digest('hex')
}

async function readTakenAt(filePath: string): Promise<string | null> {
  try {
    const tags = await exifr.parse(filePath, { tiff: true, exif: true, gps: false })
    const raw = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.ModifyDate
    if (!raw) return null
    const d = new Date(String(raw))
    return isNaN(d.getTime()) ? null : d.toISOString()
  } catch {
    return null
  }
}

async function makeThumbnail(filePath: string, mtimeMs: number, size: number): Promise<string | null> {
  const key = thumbKey(filePath, mtimeMs, size)
  const thumbPath = path.join(CACHE_DIR, `${key}.jpg`)
  if (fs.existsSync(thumbPath)) return thumbPath
  try {
    await sharp(filePath)
      .rotate() // 按 EXIF 方向摆正
      .resize({ width: THUMB_SIZE, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toFile(thumbPath)
    return thumbPath
  } catch {
    return null
  }
}

function rowToPhoto(row: PhotoRow): Photo {
  return {
    id: row.id,
    path: row.path,
    filename: row.filename,
    width: row.width,
    height: row.height,
    size: row.size,
    takenAt: row.taken_at,
    importedAt: row.imported_at,
    rating: row.rating,
    thumbnailPath: row.thumbnail_path
  }
}

function photoId(filePath: string): string {
  return createHash('md5').update(filePath).digest('hex')
}

export async function scanFolder(
  folder: string,
  onProgress?: (done: number, total: number) => void
): Promise<ScanSummary> {
  const files = walkDir(folder)
  const db = getDb()
  let added = 0
  let updated = 0
  let done = 0

  for (let i = 0; i < files.length; i += BATCH) {
    const batch = files.slice(i, i + BATCH)
    await Promise.all(
      batch.map(async (f) => {
        const prev = db
          .prepare('SELECT * FROM photos WHERE path = ?')
          .get(f.path) as PhotoRow | undefined

        // 文件未变更且缩略图仍在 → 跳过处理
        if (
          prev &&
          prev.file_mtime === Math.round(f.mtimeMs) &&
          prev.size === f.size &&
          prev.thumbnail_path &&
          fs.existsSync(prev.thumbnail_path)
        ) {
          return
        }

        const [thumbPath, takenAt, meta] = await Promise.all([
          makeThumbnail(f.path, f.mtimeMs, f.size),
          readTakenAt(f.path),
          sharp(f.path)
            .metadata()
            .catch(() => null)
        ])

        const importedAt = new Date().toISOString()
        const info: PhotoRow = {
          id: photoId(f.path),
          path: f.path,
          filename: path.basename(f.path),
          width: meta?.width ?? null,
          height: meta?.height ?? null,
          size: f.size,
          taken_at: takenAt,
          imported_at: prev?.imported_at ?? importedAt,
          rating: prev?.rating ?? 0,
          is_deleted: prev?.is_deleted ?? 0,
          thumbnail_path: thumbPath,
          file_mtime: Math.round(f.mtimeMs)
        }

        db.prepare(
          `INSERT INTO photos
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
             file_mtime = excluded.file_mtime`
        ).run(info)

        if (prev) updated++
        else added++
      })
    )
    done += batch.length
    onProgress?.(done, files.length)
  }

  return { folder, total: files.length, added, updated }
}

export function listPhotos(): Photo[] {
  const db = getDb()
  const rows = db
    .prepare(
      'SELECT * FROM photos WHERE is_deleted = 0 ORDER BY COALESCE(taken_at, imported_at) DESC'
    )
    .all() as PhotoRow[]
  return rows.map(rowToPhoto)
}

export function registerLibraryHandlers(): void {
  ipcMain.handle('library:scan', async (event: IpcMainInvokeEvent) => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths.length) return null

    const folder = result.filePaths[0]
    const summary = await scanFolder(folder, (done, total) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('library:progress', { done, total })
      }
    })
    return summary
  })

  ipcMain.handle('library:getPhotos', () => listPhotos())
}
