export type ToastLevel = 'success' | 'error' | 'info'

export type AppToast = {
  id: string
  level: ToastLevel
  message: string
  durationMs?: number
}

type ToastListener = (toast: AppToast) => void

const listeners = new Set<ToastListener>()

export const emitToast = (
  level: ToastLevel,
  message: string,
  durationMs?: number,
) => {
  const toast: AppToast = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    level,
    message,
    durationMs,
  }

  for (const listener of listeners) {
    listener(toast)
  }
}

export const subscribeToToasts = (listener: ToastListener) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}
