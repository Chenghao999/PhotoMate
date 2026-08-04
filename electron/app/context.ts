import type Database from 'better-sqlite3'
import type { DialogService } from '../infra/dialogs.service'
import type { ExifService } from '../infra/exif.service'
import type { ThumbnailService } from '../infra/thumbnail.service'
import type { IpcRegistrar } from '../ipc/registry'
import type { PhotoRepository } from '../repositories/photo.repository'
import type { GpsService } from '../modules/gps/service'
import type { LibraryService } from '../modules/library/service'

// 模块共享的基础设施（由 bootstrap 组装，模块只读不建）
export interface ModuleInfra {
  db: Database.Database
  dialogs: DialogService
  photos: PhotoRepository
  exif: ExifService
  thumbnails: ThumbnailService
}

// 模块注册后向 services 容器登记自己的服务，供其他模块按需取用
export interface Services {
  library: LibraryService
  gps: GpsService
}

export interface ModuleContext {
  infra: ModuleInfra
  ipc: IpcRegistrar
  services: Services
}

export interface PhotoMateModule {
  name: string
  register(ctx: ModuleContext): void
}
