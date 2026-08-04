import type { PhotoMateModule } from '../app/context'
import { gpsModule } from './gps'
import { libraryModule } from './library'

// 模块注册表：新增功能在这里追加一行即可
export const modules: PhotoMateModule[] = [libraryModule, gpsModule]
