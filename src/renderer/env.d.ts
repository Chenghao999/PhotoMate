interface PhotomateAPI {
  invoke: (channel: string, ...args: unknown[]) => Promise<unknown>
  fileUrl: (filePath: string) => string
  on: (channel: string, callback: (...args: unknown[]) => void) => void
  off: (channel: string, callback: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    photomate: PhotomateAPI
  }
}

export {}
