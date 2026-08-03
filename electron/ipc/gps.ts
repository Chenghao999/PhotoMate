import { ipcMain, dialog } from 'electron'
import { exiftool } from 'exiftool-vendored'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.heic', '.heif', '.tiff', '.tif', '.webp'])

interface PhotoInfo {
  path: string
  filename: string
  takenAt: Date | null
  lat: number | null
  lon: number | null
}

function walkDir(dir: string): string[] {
  const results: string[] = []
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        results.push(...walkDir(fullPath))
      } else if (IMAGE_EXTS.has(path.extname(entry.name).toLowerCase())) {
        results.push(fullPath)
      }
    }
  } catch {}
  return results
}

async function readPhotoInfo(filePath: string): Promise<PhotoInfo> {
  try {
    const tags = await exiftool.read(filePath)
    const lat = tags.GPSLatitude ?? null
    const lon = tags.GPSLongitude ?? null
    const takenAt = tags.DateTimeOriginal
      ? new Date(tags.DateTimeOriginal.toString())
      : tags.CreateDate
        ? new Date(tags.CreateDate.toString())
        : null
    return {
      path: filePath,
      filename: path.basename(filePath),
      takenAt: takenAt && !isNaN(takenAt.getTime()) ? takenAt : null,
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

export function registerGpsHandlers(): void {
  // Scan folder: return { noGps, withGps }
  ipcMain.handle('gps:scan', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths.length) return null

    const folder = result.filePaths[0]
    const files = walkDir(folder)

    const infos: PhotoInfo[] = []
    // Process in batches to avoid too many concurrent exiftool calls
    const BATCH = 20
    for (let i = 0; i < files.length; i += BATCH) {
      const batch = files.slice(i, i + BATCH)
      const results = await Promise.all(batch.map(readPhotoInfo))
      infos.push(...results)
    }

    const noGps = infos.filter((p) => p.lat === null || p.lon === null)
    const withGps = infos.filter((p) => p.lat !== null && p.lon !== null)

    return {
      folder,
      noGps: noGps.map((p) => ({ ...p, takenAt: p.takenAt?.toISOString() ?? null })),
      withGps: withGps.map((p) => ({ ...p, takenAt: p.takenAt?.toISOString() ?? null }))
    }
  })

  // Suggest nearest GPS donors for a no-GPS photo (top 5 by time diff)
  ipcMain.handle(
    'gps:suggest',
    (
      _e,
      targetIso: string | null,
      withGps: Array<{ path: string; filename: string; takenAt: string | null; lat: number; lon: number }>
    ) => {
      const target = targetIso ? new Date(targetIso) : null
      const sorted = [...withGps]
        .map((p) => ({
          ...p,
          diff: timeDiffMs(target, p.takenAt ? new Date(p.takenAt) : null)
        }))
        .sort((a, b) => a.diff - b.diff)
        .slice(0, 5)
      return sorted
    }
  )

  // Copy GPS from donor to target file (in-place, modifies original)
  ipcMain.handle('gps:copyInPlace', async (_e, targetPath: string, lat: number, lon: number) => {
    await exiftool.write(targetPath, { GPSLatitude: lat, GPSLongitude: lon }, ['-overwrite_original'])
    return { ok: true }
  })

  // Copy target to temp folder with GPS applied, leaving original untouched
  ipcMain.handle(
    'gps:copyToTemp',
    async (_e, targetPath: string, lat: number, lon: number, destDir?: string) => {
      const outDir = destDir || path.join(os.tmpdir(), 'photomate-gps-fixed')
      if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

      const destPath = path.join(outDir, path.basename(targetPath))
      fs.copyFileSync(targetPath, destPath)
      await exiftool.write(destPath, { GPSLatitude: lat, GPSLongitude: lon }, ['-overwrite_original'])
      return { ok: true, destPath, outDir }
    }
  )

  // Let user choose a custom output folder
  ipcMain.handle('gps:chooseOutputDir', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    if (result.canceled) return null
    return result.filePaths[0]
  })
}
