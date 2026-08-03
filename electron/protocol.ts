import { protocol, net } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import { pathToFileURL } from 'url'

const IMAGE_EXTS = new Set([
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

// 在 app ready 之前注册协议特权
export function registerSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'photomate',
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
    }
  ])
}

// photomate://image/?p=<绝对路径> → 本地图片文件
export function registerPhotoScheme(): void {
  protocol.handle('photomate', (request) => {
    const url = new URL(request.url)
    const filePath = url.searchParams.get('p')
    if (!filePath) return new Response('missing path', { status: 400 })
    if (!IMAGE_EXTS.has(path.extname(filePath).toLowerCase())) {
      return new Response('not an image', { status: 403 })
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      return new Response('not found', { status: 404 })
    }
    return net.fetch(pathToFileURL(filePath).toString())
  })
}
