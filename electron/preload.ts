import { contextBridge, ipcRenderer } from 'electron'
import type { PhotomateApi, PhotomateEvents } from '../shared/contracts/api'
import type { IpcChannel, IpcRequest, IpcResponse } from '../shared/contracts/ipc'

interface IpcOkShape {
  ok: true
  data: unknown
}

interface IpcErrShape {
  ok: false
  error: { code: string; message: string }
}

function isIpcOk(value: unknown): value is IpcOkShape {
  return !!value && typeof value === 'object' && (value as { ok?: unknown }).ok === true
}

function isIpcErr(value: unknown): value is IpcErrShape {
  return (
    !!value &&
    typeof value === 'object' &&
    (value as { ok?: unknown }).ok === false &&
    !!(value as { error?: unknown }).error
  )
}

// 类型化调用：通道名、参数、返回值全部来自 shared 契约
function call<K extends IpcChannel>(channel: K, req: IpcRequest<K>): Promise<IpcResponse<K>> {
  return ipcRenderer.invoke(channel, req).then((result: unknown) => {
    if (isIpcOk(result)) return result.data as IpcResponse<K>
    if (isIpcErr(result)) {
      const error = new Error(`${result.error.code}: ${result.error.message}`) as Error & {
        code?: string
      }
      error.code = result.error.code
      throw error
    }
    return result as IpcResponse<K>
  })
}

// 事件订阅：返回取消订阅函数，避免组件卸载后泄漏
function on<E extends keyof PhotomateEvents>(event: E, callback: PhotomateEvents[E]): () => void {
  const listener = (_event: unknown, payload: unknown): void => {
    ;(callback as (p: unknown) => void)(payload)
  }
  ipcRenderer.on(event, listener as never)
  return () => ipcRenderer.removeListener(event, listener as never)
}

const api: PhotomateApi = {
  library: {
    scan: () => call('library:scan', undefined),
    getPhotos: () => call('library:getPhotos', undefined)
  },
  gps: {
    scan: () => call('gps:scan', undefined),
    suggest: (target, donors) => call('gps:suggest', { target, donors }),
    copyInPlace: (targetPath, lat, lon) => call('gps:copyInPlace', { targetPath, lat, lon }),
    copyToTemp: (targetPath, lat, lon, destDir) =>
      call('gps:copyToTemp', { targetPath, lat, lon, destDir }),
    chooseOutputDir: () => call('gps:chooseOutputDir', undefined)
  },
  fileUrl: (filePath) => `photomate://image/?p=${encodeURIComponent(filePath)}`,
  on
}

contextBridge.exposeInMainWorld('photomate', api)
