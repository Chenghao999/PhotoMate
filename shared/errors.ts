// 跨进程错误契约：主进程抛出 AppError，经 IPC 序列化为 AppErrorPayload

export type AppErrorCode =
  | 'INVALID_ARGUMENT'
  | 'NOT_FOUND'
  | 'NOT_IMAGE'
  | 'IO_ERROR'
  | 'EXIF_ERROR'
  | 'INTERNAL'

export interface AppErrorPayload {
  code: AppErrorCode
  message: string
  details?: unknown
}

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly details?: unknown

  constructor(code: AppErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }

  toJSON(): AppErrorPayload {
    return { code: this.code, message: this.message, details: this.details }
  }

  static from(error: unknown): AppError {
    if (error instanceof AppError) return error
    if (error instanceof Error) return new AppError('INTERNAL', error.message)
    return new AppError('INTERNAL', String(error))
  }
}
