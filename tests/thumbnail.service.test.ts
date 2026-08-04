import { describe, expect, it } from 'vitest'
import { ThumbnailService } from '../electron/infra/thumbnail.service'

describe('ThumbnailService.thumbKey', () => {
  it('相同输入产出相同 key，任一输入变化则 key 变化', () => {
    const svc = new ThumbnailService()
    const a = svc.thumbKey('/a.jpg', 123, 456)

    expect(a).toBe(svc.thumbKey('/a.jpg', 123, 456))
    expect(a).not.toBe(svc.thumbKey('/a.jpg', 124, 456))
    expect(a).not.toBe(svc.thumbKey('/b.jpg', 123, 456))
    expect(a).not.toBe(svc.thumbKey('/a.jpg', 123, 457))
  })
})
