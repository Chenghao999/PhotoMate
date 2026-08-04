import * as fs from 'fs'
import * as path from 'path'
import { IMAGE_EXTS } from '../../shared/constants'

export interface WalkedFile {
  path: string
  size: number
  mtimeMs: number
}

function isImage(entryName: string): boolean {
  return IMAGE_EXTS.has(path.extname(entryName).toLowerCase())
}

// 递归收集目录下所有图片文件（带 size/mtime，供图库扫描使用）
export function walkImageFiles(dir: string, out: WalkedFile[] = []): WalkedFile[] {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walkImageFiles(fullPath, out)
      } else if (entry.isFile() && isImage(entry.name)) {
        try {
          const st = fs.statSync(fullPath)
          out.push({ path: fullPath, size: st.size, mtimeMs: st.mtimeMs })
        } catch {
          // 跳过不可读文件
        }
      }
    }
  } catch {
    // 跳过不可读目录
  }
  return out
}

// 只返回路径列表（供 GPS 等只需要路径的功能使用）
export function listImageFiles(dir: string): string[] {
  return walkImageFiles(dir).map((file) => file.path)
}
