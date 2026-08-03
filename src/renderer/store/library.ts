import { create } from 'zustand'

export interface Photo {
  id: string
  path: string
  filename: string
  width: number | null
  height: number | null
  size: number
  takenAt: string | null
  importedAt: string
  rating: number
  thumbnailPath: string | null
}

export interface ScanSummary {
  folder: string
  total: number
  added: number
  updated: number
}

interface LibraryState {
  photos: Photo[]
  folder: string | null
  scanning: boolean
  progress: { done: number; total: number } | null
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
      const res = await window.photomate.invoke('library:scan')
      if (res) {
        const summary = res as ScanSummary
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
      const photos = await window.photomate.invoke('library:getPhotos')
      set({ photos: photos as Photo[] })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) })
    }
  }
}))

// 扫描进度事件（主进程按批次推送）
window.photomate.on('library:progress', (done, total) => {
  useLibraryStore.setState({ progress: { done: done as number, total: total as number } })
})
