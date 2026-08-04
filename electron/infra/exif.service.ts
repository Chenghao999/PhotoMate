import exifr from 'exifr'

export class ExifService {
  // 读取 EXIF 拍摄时间；读取失败返回 null（与重构前行为一致）
  async readTakenAt(filePath: string): Promise<string | null> {
    try {
      const tags = await exifr.parse(filePath, { tiff: true, exif: true, gps: false })
      const raw = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.ModifyDate
      if (!raw) return null
      const date = new Date(String(raw))
      return isNaN(date.getTime()) ? null : date.toISOString()
    } catch {
      return null
    }
  }
}
