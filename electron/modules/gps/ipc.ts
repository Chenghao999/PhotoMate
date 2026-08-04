import * as fs from 'fs'
import { AppError } from '../../../shared/errors'
import type { ModuleContext } from '../../app/context'
import type { GpsService } from './service'

function assertTargetPath(targetPath: unknown): asserts targetPath is string {
  if (
    typeof targetPath !== 'string' ||
    !fs.existsSync(targetPath) ||
    fs.statSync(targetPath).isDirectory()
  ) {
    throw new AppError('INVALID_ARGUMENT', '目标文件不存在或不是文件')
  }
}

function assertCoords(lat: unknown, lon: unknown): void {
  if (
    typeof lat !== 'number' ||
    typeof lon !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    throw new AppError('INVALID_ARGUMENT', '坐标数值不合法')
  }
}

export function registerGpsIpc(ctx: ModuleContext, service: GpsService): void {
  ctx.ipc.handle('gps:scan', async () => {
    const folder = await ctx.infra.dialogs.pickFolder()
    if (!folder) return null
    return service.scanFolder(folder)
  })

  ctx.ipc.handle('gps:suggest', async ({ target, donors }) => {
    if (!target || !Array.isArray(donors)) {
      throw new AppError('INVALID_ARGUMENT', '参数不合法')
    }
    return service.suggest(target, donors)
  })

  ctx.ipc.handle('gps:copyInPlace', async ({ targetPath, lat, lon }) => {
    assertTargetPath(targetPath)
    assertCoords(lat, lon)
    await service.copyInPlace(targetPath, lat, lon)
  })

  ctx.ipc.handle('gps:copyToTemp', async ({ targetPath, lat, lon, destDir }) => {
    assertTargetPath(targetPath)
    assertCoords(lat, lon)
    if (destDir !== undefined && typeof destDir !== 'string') {
      throw new AppError('INVALID_ARGUMENT', '输出目录不合法')
    }
    return service.copyToTemp(targetPath, lat, lon, destDir)
  })

  ctx.ipc.handle('gps:chooseOutputDir', () => ctx.infra.dialogs.pickOutputDir())
}
