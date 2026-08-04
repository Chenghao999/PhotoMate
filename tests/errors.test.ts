import { describe, expect, it } from 'vitest'
import { AppError } from '../shared/errors'

describe('AppError', () => {
  it('toJSON 保留 code/message/details', () => {
    const err = new AppError('NOT_FOUND', 'missing file', { path: '/x' })
    expect(err.toJSON()).toEqual({
      code: 'NOT_FOUND',
      message: 'missing file',
      details: { path: '/x' }
    })
  })

  it('from 保留 AppError，并把普通 Error 包装为 INTERNAL', () => {
    const original = new AppError('IO_ERROR', 'io failed')
    expect(AppError.from(original)).toBe(original)

    const wrapped = AppError.from(new Error('boom'))
    expect(wrapped.code).toBe('INTERNAL')
    expect(wrapped.message).toBe('boom')
  })
})
