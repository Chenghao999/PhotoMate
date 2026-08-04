import { describe, expect, it } from 'vitest'
import { GpsServiceImpl } from '../electron/modules/gps/service'
import type { GpsPhoto } from '../shared/contracts/domain'

function photo(path: string, takenAt: string | null, lat = 10, lon = 20): GpsPhoto {
  return { path, filename: path.split('/').pop() ?? path, takenAt, lat, lon }
}

describe('GpsServiceImpl.suggest', () => {
  it('按时间差升序返回最多 5 个候选', () => {
    const service = new GpsServiceImpl()
    const target = photo('/t.jpg', '2024-01-01T10:00:00.000Z')
    const donors = [
      photo('/d0.jpg', '2024-01-01T10:00:00.000Z'),
      photo('/d1.jpg', '2024-01-01T10:05:00.000Z'),
      photo('/d2.jpg', '2024-01-01T09:55:00.000Z'),
      photo('/d3.jpg', '2024-01-01T11:00:00.000Z'),
      photo('/d4.jpg', '2024-01-01T08:00:00.000Z'),
      photo('/d5.jpg', '2024-01-01T10:02:00.000Z')
    ]

    const result = service.suggest(target, donors)

    expect(result).toHaveLength(5)
    expect(result.map((r) => r.path)).toEqual([
      '/d0.jpg',
      '/d5.jpg',
      '/d1.jpg',
      '/d2.jpg',
      '/d3.jpg'
    ])
  })

  it('缺少拍摄时间的候选排在末尾（diff 为 Infinity）', () => {
    const service = new GpsServiceImpl()
    const target = photo('/t.jpg', '2024-01-01T10:00:00.000Z')
    const donors = [photo('/x.jpg', '2024-01-01T10:01:00.000Z'), photo('/y.jpg', null)]

    const result = service.suggest(target, donors)

    expect(result).toHaveLength(2)
    expect(result[0].path).toBe('/x.jpg')
    expect(result[1].path).toBe('/y.jpg')
    expect(result[1].diff).toBe(Infinity)
  })
})
