import type { AppErrorPayload } from '../errors'
import type {
  GpsPhoto,
  GpsScanResult,
  GpsSuggestion,
  GpsWriteResult,
  Photo,
  ScanSummary
} from './domain'

// 全部 IPC 通道清单：主进程注册与契约自检的唯一事实来源
export const IPC_CHANNELS = [
  'library:scan',
  'library:getPhotos',
  'gps:scan',
  'gps:suggest',
  'gps:copyInPlace',
  'gps:copyToTemp',
  'gps:chooseOutputDir'
] as const

export type IpcChannel = (typeof IPC_CHANNELS)[number]

// 编译期保证：IpcHandlerMap 必须覆盖 IPC_CHANNELS 中的每个通道
type EnsureComplete<M extends Record<IpcChannel, unknown>> = M

export interface IpcHandlerMap {
  'library:scan': { req: void; res: ScanSummary | null }
  'library:getPhotos': { req: void; res: Photo[] }
  'gps:scan': { req: void; res: GpsScanResult | null }
  'gps:suggest': { req: { target: GpsPhoto; donors: GpsPhoto[] }; res: GpsSuggestion[] }
  'gps:copyInPlace': { req: { targetPath: string; lat: number; lon: number }; res: void }
  'gps:copyToTemp': {
    req: { targetPath: string; lat: number; lon: number; destDir?: string }
    res: GpsWriteResult
  }
  'gps:chooseOutputDir': { req: void; res: string | null }
}

export type IpcRequest<K extends IpcChannel> = IpcHandlerMap[K]['req']
export type IpcResponse<K extends IpcChannel> = IpcHandlerMap[K]['res']

// IPC 统一返回信封：成功/失败各一种结构，渲染层据此还原结构化错误
export interface IpcOk<T> {
  ok: true
  data: T
}

export interface IpcErr {
  ok: false
  error: AppErrorPayload
}

export type IpcResult<T> = IpcOk<T> | IpcErr

// 若某个通道未在 IpcHandlerMap 中声明，这里会编译报错
export type HandlerMapComplete = EnsureComplete<IpcHandlerMap>
