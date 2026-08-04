import type { PhotoMateModule } from '../../app/context'
import { registerGpsIpc } from './ipc'
import { GpsServiceImpl } from './service'

export const gpsModule: PhotoMateModule = {
  name: 'gps',
  register(ctx) {
    const service = new GpsServiceImpl()
    ctx.services.gps = service
    registerGpsIpc(ctx, service)
  }
}
