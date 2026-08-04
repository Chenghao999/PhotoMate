import { IpcRegistrar } from '../ipc/registry'
import { DialogService } from '../infra/dialogs.service'
import { getDb } from '../infra/db'
import { ExifService } from '../infra/exif.service'
import { ThumbnailService } from '../infra/thumbnail.service'
import { PhotoRepository } from '../repositories/photo.repository'
import type { ModuleContext, ModuleInfra, PhotoMateModule, Services } from './context'

// 组装模块上下文并按序注册所有模块
export function bootstrap(modules: PhotoMateModule[]): void {
  const infra: ModuleInfra = {
    db: getDb(),
    dialogs: new DialogService(),
    photos: new PhotoRepository(),
    exif: new ExifService(),
    thumbnails: new ThumbnailService()
  }

  const ipc = new IpcRegistrar()
  const services = {} as Services
  const ctx: ModuleContext = { infra, ipc, services }

  for (const module of modules) {
    module.register(ctx)
  }

  // 契约自检：遗漏注册的通道直接暴露在日志里（测试环境可升级为抛错）
  const missing = ipc.missing()
  if (missing.length > 0) {
    console.error(`[bootstrap] 以下 IPC 通道未注册 handler: ${missing.join(', ')}`)
  }
}
