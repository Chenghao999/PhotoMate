import { dialog } from 'electron'

// 对话框封装：把 Electron dialog 隔离在基础设施层，业务模块不直接使用
export class DialogService {
  async pickFolder(): Promise<string | null> {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  }

  async pickOutputDir(): Promise<string | null> {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled) return null
    return result.filePaths[0]
  }
}
