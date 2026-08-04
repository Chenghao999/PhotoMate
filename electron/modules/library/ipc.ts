import type { ModuleContext } from '../../app/context'
import type { LibraryService } from './service'

export function registerLibraryIpc(ctx: ModuleContext, service: LibraryService): void {
  ctx.ipc.handle('library:scan', async () => {
    const folder = await ctx.infra.dialogs.pickFolder()
    if (!folder) return null
    return service.scanFolder(folder, (progress) => ctx.ipc.send('library:progress', progress))
  })

  ctx.ipc.handle('library:getPhotos', () => service.listPhotos())
}
