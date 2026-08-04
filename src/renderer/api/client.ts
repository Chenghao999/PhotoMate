import type { PhotomateApi } from '../../../shared/contracts/api'

// 渲染层统一入口：所有主进程调用都经由 window.photomate（preload 暴露的类型化桥）
export const client: PhotomateApi = window.photomate
