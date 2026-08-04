import type { PhotoMateModule } from '../../app/context'
import { registerLibraryIpc } from './ipc'
import { LibraryServiceImpl } from './service'

export const libraryModule: PhotoMateModule = {
  name: 'library',
  register(ctx) {
    const service = new LibraryServiceImpl(ctx.infra)
    ctx.services.library = service
    registerLibraryIpc(ctx, service)
  }
}
