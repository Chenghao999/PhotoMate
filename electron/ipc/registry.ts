import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { PhotomateEvents } from '../../shared/contracts/api'
import {
  IPC_CHANNELS,
  type IpcChannel,
  type IpcRequest,
  type IpcResponse,
  type IpcResult
} from '../../shared/contracts/ipc'
import { AppError } from '../../shared/errors'

// 支持同步与异步两种 handler，统一由 await 收敛
type Handler<K extends IpcChannel> = (
  req: IpcRequest<K>
) => IpcResponse<K> | Promise<IpcResponse<K>>

// 类型化 IPC 注册器：通道名/参数/返回值全部由 shared 契约驱动，
// 并统一把异常包装成 { ok:false, error } 信封，保证渲染层能还原结构化错误
export class IpcRegistrar {
  private readonly registered = new Set<IpcChannel>()

  handle<K extends IpcChannel>(channel: K, handler: Handler<K>): void {
    this.registered.add(channel)

    ipcMain.handle(
      channel,
      async (_event: IpcMainInvokeEvent, raw: unknown): Promise<IpcResult<IpcResponse<K>>> => {
        try {
          const data = await handler(raw as IpcRequest<K>)
          return { ok: true, data }
        } catch (error) {
          const appError = error instanceof AppError ? error : AppError.from(error)
          return { ok: false, error: appError.toJSON() }
        }
      }
    )
  }

  // 向所有窗口推送单向事件（如进度）
  send<E extends keyof PhotomateEvents>(
    event: E,
    payload: Parameters<PhotomateEvents[E]>[0]
  ): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.webContents.isDestroyed()) win.webContents.send(event, payload)
    }
  }

  // 契约自检：返回已声明但未注册 handler 的通道
  missing(): IpcChannel[] {
    return IPC_CHANNELS.filter((channel) => !this.registered.has(channel))
  }
}
