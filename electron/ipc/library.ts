import { ipcMain, dialog, type IpcMainInvokeEvent } from 'electron'
import { scanFolder, listPhotos } from '../library/scan'

export function registerLibraryHandlers(): void {
  ipcMain.handle('library:scan', async (event: IpcMainInvokeEvent) => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths.length) return null

    const folder = result.filePaths[0]
    const summary = await scanFolder(folder, (done, total) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('library:progress', { done, total })
      }
    })
    return summary
  })

  ipcMain.handle('library:getPhotos', () => listPhotos())
}
