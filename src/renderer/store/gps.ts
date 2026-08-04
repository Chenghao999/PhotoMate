import { create } from 'zustand'
import { client } from '../api/client'
import type {
  GpsPhoto,
  GpsScanResult,
  GpsSuggestion
} from '../../../shared/contracts/domain'

export type GpsApplyMode = 'inPlace' | 'toTemp'

export interface GpsApplyResult {
  mode: GpsApplyMode
  destPath?: string
  outDir?: string
}

interface GpsState {
  scanning: boolean
  result: GpsScanResult | null
  selected: GpsPhoto | null
  suggestions: GpsSuggestion[]
  outputDir: string
  processing: boolean
  error: string
  scan: () => Promise<GpsScanResult | null>
  select: (photo: GpsPhoto) => Promise<void>
  chooseOutputDir: () => Promise<string | null>
  apply: (mode: GpsApplyMode, donor: GpsSuggestion) => Promise<GpsApplyResult | null>
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const useGpsStore = create<GpsState>((set, get) => ({
  scanning: false,
  result: null,
  selected: null,
  suggestions: [],
  outputDir: '',
  processing: false,
  error: '',

  scan: async () => {
    set({ scanning: true, error: '' })
    try {
      const result = await client.gps.scan()
      set({ result, selected: null, suggestions: [], outputDir: '' })
      return result
    } catch (e) {
      set({ error: message(e) })
      return null
    } finally {
      set({ scanning: false })
    }
  },

  select: async (photo) => {
    set({ selected: photo, error: '' })
    const result = get().result
    if (!result) return
    try {
      set({ suggestions: await client.gps.suggest(photo, result.withGps) })
    } catch (e) {
      set({ error: message(e), suggestions: [] })
    }
  },

  chooseOutputDir: async () => {
    try {
      const dir = await client.gps.chooseOutputDir()
      if (dir) set({ outputDir: dir })
      return dir
    } catch (e) {
      set({ error: message(e) })
      return null
    }
  },

  apply: async (mode, donor) => {
    const selected = get().selected
    if (!selected) return null
    set({ processing: true, error: '' })
    try {
      let destPath: string | undefined
      let outDir: string | undefined
      if (mode === 'inPlace') {
        await client.gps.copyInPlace(selected.path, donor.lat, donor.lon)
      } else {
        const result = await client.gps.copyToTemp(
          selected.path,
          donor.lat,
          donor.lon,
          get().outputDir || undefined
        )
        destPath = result.destPath
        outDir = result.outDir
      }
      // 写入成功后从无 GPS 列表移除
      set((state) => ({
        result: state.result
          ? {
              ...state.result,
              noGps: state.result.noGps.filter((p) => p.path !== selected.path)
            }
          : state.result,
        selected: null,
        suggestions: [],
        outputDir: outDir ?? state.outputDir
      }))
      return { mode, destPath, outDir }
    } catch (e) {
      set({ error: message(e) })
      return null
    } finally {
      set({ processing: false })
    }
  }
}))
