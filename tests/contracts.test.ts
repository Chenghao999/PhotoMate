import { describe, expect, it } from 'vitest'
import { IPC_CHANNELS } from '../shared/contracts/ipc'

describe('IPC contract', () => {
  it('通道清单无重复', () => {
    expect(new Set(IPC_CHANNELS).size).toBe(IPC_CHANNELS.length)
  })

  it('通道命名遵循 module:action 约定', () => {
    for (const channel of IPC_CHANNELS) {
      expect(channel).toMatch(/^[a-z]+:[a-zA-Z]+$/)
    }
  })
})
