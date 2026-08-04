import { create } from 'zustand'
import { client } from '../api/client'
import type { Photo, ProgressPayload } from '../../../shared/contracts/domain'

interface LibraryState {
  photos: Photo[]
  folder: string | null
  scanning: boolean
  progress: ProgressPayload | null
  error: string
  scan: () => Promise<void>
  load: () => Promise<void>
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  photos: [],
  folder: null,
  scanning: false,
  progress: null,
  error: '',

  scan: async () => {
    set({ scanning: true, progress: null, error: '' })
    try {
      const summary = await client.library.scan()
      if (summary) {
        set({ folder: summary.folder })
        await get().load()
      }
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) })
    } finally {
      set({ scanning: false, progress: null })
    }
  },

  load: async () => {
    try {
      set({ photos: await client.library.getPhotos() })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) })
    }
  }
}))

// 扫描进度事件（主进程按批次推送）
client.on('library:progress', (progress) => {
  useLibraryStore.setState({ progress })
})
