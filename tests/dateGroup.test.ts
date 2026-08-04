import { describe, expect, it } from 'vitest'
import { dayKey, groupByDay, sortableTime } from '../src/renderer/utils/dateGroup'
import type { Photo } from '../shared/contracts/domain'

function photo(id: string, takenAt: string | null, importedAt = '2024-01-01T00:00:00.000Z'): Photo {
  return {
    id,
    path: `/p/${id}.jpg`,
    filename: `${id}.jpg`,
    width: null,
    height: null,
    size: 1,
    takenAt,
    importedAt,
    rating: 0,
    thumbnailPath: null
  }
}

describe('dateGroup', () => {
  it('dayKey 生成 y-m-d', () => {
    expect(dayKey('2024-01-05T10:00:00.000Z')).toBe('2024-1-5')
  })

  it('sortableTime 优先 takenAt，缺失时回退 importedAt', () => {
    expect(sortableTime(photo('a', '2024-02-02T00:00:00.000Z'))).toBe('2024-02-02T00:00:00.000Z')
    expect(sortableTime(photo('b', null, '2024-03-03T00:00:00.000Z'))).toBe(
      '2024-03-03T00:00:00.000Z'
    )
  })

  it('groupByDay 按天分组并调用 label', () => {
    const photos = [
      photo('a', '2024-01-01T09:00:00.000Z'),
      photo('b', '2024-01-01T10:00:00.000Z'),
      photo('c', '2024-01-02T09:00:00.000Z'),
      photo('d', null, '2024-01-02T10:00:00.000Z')
    ]

    const groups = groupByDay(photos, (items) => `label-${items.length}`)

    expect(groups).toHaveLength(2)
    expect(groups[0].key).toBe('2024-1-1')
    expect(groups[0].items.map((p) => p.id)).toEqual(['a', 'b'])
    expect(groups[0].label).toBe('label-2')
    expect(groups[1].key).toBe('2024-1-2')
    expect(groups[1].label).toBe('label-2')
  })
})
