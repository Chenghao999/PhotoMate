// 跨进程共享的领域类型：渲染层、主进程、preload 都从这里导入

export interface Photo {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  takenAt: string | null // EXIF 拍摄时间（ISO 字符串）
  importedAt: string
  rating: number
  thumbnailPath: string | null
}

export interface ScanSummary {
  folder: string
  total: number
  added: number
  updated: number
}

export interface ProgressPayload {
  done: number
  total: number
}

export interface GpsPhoto {
  path: string
  filename: string
  takenAt: string | null
  lat: number | null
  lon: number | null
}

export interface GpsSuggestion extends GpsPhoto {
  lat: number
  lon: number
  diff: number // 与目标拍摄时间的毫秒差
}

export interface GpsScanResult {
  folder: string
  noGps: GpsPhoto[]
  withGps: GpsPhoto[]
}

export interface GpsWriteResult {
  ok: boolean
  destPath?: string // copyToTemp 时返回
  outDir?: string
}
