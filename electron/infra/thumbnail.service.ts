import { createHash } from 'crypto'
import * as fs from 'fs'
import * as path from 'path'
import sharp from 'sharp'
import { THUMB_QUALITY, THUMB_SIZE } from '../../shared/constants'
import { CACHE_DIR } from './db'

export class ThumbnailService {
  thumbKey(filePath: string, mtimeMs: number, size: number): string {
    return createHash('md5').update(`${filePath}|${mtimeMs}|${size}`).digest('hex')
  }

  exists(filePath: string): boolean {
    return fs.existsSync(filePath)
  }

  // 生成/复用缩略图；失败返回 null（与重构前行为一致）
  async make(filePath: string, mtimeMs: number, size: number): Promise<string | null> {
    const key = this.thumbKey(filePath, mtimeMs, size)
    const thumbPath = path.join(CACHE_DIR, `${key}.jpg`)
    if (fs.existsSync(thumbPath)) return thumbPath
    try {
      await sharp(filePath)
        .rotate() // honor EXIF orientation
        .resize({ width: THUMB_SIZE, withoutEnlargement: true })
        .jpeg({ quality: THUMB_QUALITY })
        .toFile(thumbPath)
      return thumbPath
    } catch {
      return null
    }
  }
}
