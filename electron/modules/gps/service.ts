import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { exiftool } from 'exiftool-vendored'
import type {
  GpsPhoto,
  GpsScanResult,
  GpsSuggestion,
  GpsWriteResult
} from '../../../shared/contracts/domain'
import { listImageFiles } from '../../infra/file-discovery'

const BATCH = 20

export interface GpsService {
  scanFolder(folder: string): Promise<GpsScanResult>
  suggest(target: GpsPhoto, donors: GpsPhoto[]): GpsSuggestion[]
  copyInPlace(targetPath: string, lat: number, lon: number): Promise<void>
  copyToTemp(targetPath: string, lat: number, lon: number, destDir?: string): Promise<GpsWriteResult>
}

async function readPhotoInfo(filePath: string): Promise<GpsPhoto> {
  try {
    const tags = await exiftool.read(filePath)
    const lat = tags.GPSLatitude ?? null
    const lon = tags.GPSLongitude ?? null
    const rawTakenAt = tags.DateTimeOriginal ?? tags.CreateDate
    const takenAt = rawTakenAt ? new Date(String(rawTakenAt)) : null
    return {
      path: filePath,
      filename: path.basename(filePath),
      takenAt: takenAt && !isNaN(takenAt.getTime()) ? takenAt.toISOString() : null,
      lat: typeof lat === 'number' ? lat : null,
      lon: typeof lon === 'number' ? lon : null
    }
  } catch {
    return { path: filePath, filename: path.basename(filePath), takenAt: null, lat: null, lon: null }
  }
}

function timeDiffMs(a: Date | null, b: Date | null): number {
  if (!a || !b) return Infinity
  return Math.abs(a.getTime() - b.getTime())
}

export class GpsServiceImpl implements GpsService {
  async scanFolder(folder: string): Promise<GpsScanResult> {
    const files = listImageFiles(folder)

    const infos: GpsPhoto[] = []
    // 分批处理，避免并发 exiftool 调用过多
    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH)
      infos.push(...(await Promise.all(batch.map(readPhotoInfo))))
    }

    const noGps = infos.filter((p) => p.lat === null || p.lon === null)
    const withGps = infos.filter((p) => p.lat !== null && p.lon !== null)

    return { folder, noGps, withGps }
  }

  suggest(target: GpsPhoto, donors: GpsPhoto[]): GpsSuggestion[] {
    const targetDate = target.takenAt ? new Date(target.takenAt) : null
    return donors
      .map((p) => ({
        ...p,
        diff: timeDiffMs(targetDate, p.takenAt ? new Date(p.takenAt) : null)
      }))
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 5) as GpsSuggestion[]
  }

  async copyInPlace(targetPath: string, lat: number, lon: number): Promise<void> {
    await exiftool.write(
      targetPath,
      { GPSLatitude: lat, GPSLongitude: lon },
      ['-overwrite_original']
    )
  }

  async copyToTemp(
    targetPath: string,
    lat: number,
    lon: number,
    destDir?: string
  ): Promise<GpsWriteResult> {
    const outDir = destDir || path.join(os.tmpdir(), 'photomate-gps-fixed')
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

    const destPath = path.join(outDir, path.basename(targetPath))
    fs.copyFileSync(targetPath, destPath)
    await exiftool.write(destPath, { GPSLatitude: lat, GPSLongitude: lon }, ['-overwrite_original'])
    return { ok: true, destPath, outDir }
  }
}
