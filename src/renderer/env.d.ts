import type { PhotomateApi } from '../../shared/contracts/api'

declare global {
  interface Window {
    photomate: PhotomateApi
  }
}

export {}
