import type Database from 'better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { migrate } from '../electron/infra/migrations'
import { PhotoRepository, type PhotoRow } from '../electron/repositories/photo.repository'

// better-sqlite3 是原生模块：本地可能为 Electron ABI 编译（pnpm dev 需要），
// 此时系统 Node 下无法加载，自动跳过数据库测试；CI 全新安装时使用 Node ABI，测试会正常执行。
let DatabaseCtor: typeof Database | null = null
let dbAvailable = true
try {
  const mod = await import('better-sqlite3')
  DatabaseCtor = mod.default
  // 原生绑定要到实例化时才加载，这里主动探测一次，ABI 不匹配时捕获并跳过
  const probe = new DatabaseCtor(':memory:')
  probe.close()
} catch {
  DatabaseCtor = null
  dbAvailable = false
}

const describeDb = dbAvailable ? describe : describe.skip

let db: Database.Database
let repo: PhotoRepository

const setupDb = (): void => {
  db = new DatabaseCtor!(':memory:')
  migrate(db)
  repo = new PhotoRepository(db)
}

function row(overrides: Partial<PhotoRow> = {}): PhotoRow {
  return {
    id: 'p1',
    path: '/photos/a.jpg',
    filename: 'a.jpg',
    width: 100,
    height: 200,
    size: 1000,
    taken_at: '2024-01-01T10:00:00.000Z',
    imported_at: '2024-02-01T10:00:00.000Z',
    rating: 0,
    is_deleted: 0,
    thumbnail_path: '/cache/x.jpg',
    file_mtime: 123456,
    ...overrides
  }
}

describeDb('PhotoRepository', () => {
  beforeEach(setupDb)

  it('upsert 新增记录，findByPath 与 listActive 可查询', () => {
    repo.upsert(row())
    expect(repo.findByPath('/photos/a.jpg')).toBeDefined()
    expect(repo.listActive()).toHaveLength(1)
  })

  it('upsert 按 path 更新已有记录而不新增', () => {
    repo.upsert(row())
    repo.upsert(row({ width: 300, file_mtime: 999 }))

    const photos = repo.listActive()
    expect(photos).toHaveLength(1)
    expect(photos[0].width).toBe(300)
    expect(photos[0].file_mtime).toBe(999)
  })

  it('listActive 排除软删除照片', () => {
    repo.upsert(row({ id: 'a', path: '/a.jpg' }))
    repo.upsert(row({ id: 'b', path: '/b.jpg' }))
    db.prepare("UPDATE photos SET is_deleted = 1 WHERE path = '/b.jpg'").run()

    const photos = repo.listActive()
    expect(photos.map((p) => p.id)).toEqual(['a'])
  })
})
