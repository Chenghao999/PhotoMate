import type {
  GpsPhoto,
  GpsScanResult,
  GpsSuggestion,
  GpsWriteResult,
  Photo,
  ProgressPayload,
  ScanSummary
} from './domain'

// 渲染层通过 preload 拿到的完整类型化接口
export interface LibraryContract {
  scan(): Promise<ScanSummary | null> // 弹出目录选择；取消返回 null
  getPhotos(): Promise<Photo[]>
}

export interface GpsContract {
  scan(): Promise<GpsScanResult | null>
  suggest(target: GpsPhoto, donors: GpsPhoto[]): Promise<GpsSuggestion[]>
  copyInPlace(targetPath: string, lat: number, lon: number): Promise<void>
  copyToTemp(targetPath: string, lat: number, lon: number, destDir?: string): Promise<GpsWriteResult>
  chooseOutputDir(): Promise<string | null>
}

// 主进程 → 渲染层事件（与 IPC 通道不同，这里是单向推送）
export interface PhotomateEvents {
  'library:progress': (payload: ProgressPayload) => void
}

export interface PhotomateApi {
  library: LibraryContract
  gps: GpsContract
  fileUrl: (filePath: string) => string // photomate:// 本地图片 URL
  on<E extends keyof PhotomateEvents>(event: E, cb: PhotomateEvents[E]): () => void // 返回取消订阅函数
}
