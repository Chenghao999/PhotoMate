import { createHash } from 'crypto'
import * as path from 'path'
import sharp from 'sharp'
import type { Photo, ProgressPayload, ScanSummary } from '../../../shared/contracts/domain'
import type { ExifService } from '../../infra/exif.service'
import { walkImageFiles } from '../../infra/file-discovery'
import type { ThumbnailService } from '../../infra/thumbnail.service'
import { PhotoRepository, type PhotoRow } from '../../repositories/photo.repository'

const BATCH = 8

export interface LibraryService {
  scanFolder(folder: string, onProgress?: (progress: ProgressPayload) => void): Promise<ScanSummary>
  listPhotos(): Promise<Photo[]>
}

export interface LibraryServiceDeps {
  photos: PhotoRepository
  exif: ExifService
  thumbnails: ThumbnailService
}

function photoId(filePath: string): string {
  return createHash('md5').update(filePath).digest('hex')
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

export class LibraryServiceImpl implements LibraryService {
  constructor(private readonly deps: LibraryServiceDeps) {}

  async scanFolder(
    folder: string,
    onProgress?: (progress: ProgressPayload) => void
  ): Promise<ScanSummary> {
    const files = walkImageFiles(folder)
    let added = 0
    let updated = 0
    let done = 0

    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH)
      await Promise.all(
        batch.map(async (file) => {
          const prev = this.deps.photos.findByPath(file.path)

          // 文件未变更且缩略图仍在 → 跳过
          if (
            prev &&
            prev.file_mtime === Math.round(file.mtimeMs) &&
            prev.size === file.size &&
            prev.thumbnail_path &&
            this.deps.thumbnails.exists(prev.thumbnail_path)
          ) {
            return
          }

          const [thumbPath, takenAt, meta] = await Promise.all([
            this.deps.thumbnails.make(file.path, file.mtimeMs, file.size),
            this.deps.exif.readTakenAt(file.path),
            sharp(file.path)
              .metadata()
              .catch(() => null)
          ])

          const info: PhotoRow = {
            id: photoId(file.path),
            path: file.path,
            filename: path.basename(file.path),
            width: meta?.width ?? null,
            height: meta?.height ?? null,
            size: file.size,
            taken_at: takenAt,
            imported_at: prev?.imported_at ?? new Date().toISOString(),
            rating: prev?.rating ?? 0,
            is_deleted: prev?.is_deleted ?? 0,
            thumbnail_path: thumbPath,
            file_mtime: Math.round(file.mtimeMs)
          }

          this.deps.photos.upsert(info)
          if (prev) updated++
          else added++
        })
      )
      done += batch.length
      onProgress?.({ done, total: files.length })
    }

    return { folder, total: files.length, added, updated }
  }

  async listPhotos(): Promise<Photo[]> {
    return this.deps.photos.listActive().map(rowToPhoto)
  }
}
