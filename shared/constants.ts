// 跨进程共享常量（保持纯常量，不依赖 electron/react/node 内置模块）

export const IMAGE_EXTS: ReadonlySet<string> = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.heic',
  '.heif',
  '.tiff',
  '.tif',
  '.webp',
  '.avif'
])

export const THUMB_SIZE = 200
export const THUMB_QUALITY = 82
