import { useEffect, useState } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { AppToast, subscribeToToasts } from '../lib/feedback'

export function AppFeedback() {
  const [toasts, setToasts] = useState<AppToast[]>([])
  const mutatingCount = useIsMutating()

  useEffect(() => {
    const timeouts = new Set<number>()

    const unsubscribe = subscribeToToasts((toast) => {
      setToasts((current) => [...current, toast])

      const timeout = globalThis.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id))
        timeouts.delete(timeout)
      }, toast.durationMs ?? 3200)
      timeouts.add(timeout)
    })

    return () => {
      unsubscribe()
      for (const timeout of timeouts) {
        globalThis.clearTimeout(timeout)
      }
      timeouts.clear()
    }
  }, [])

  return (
    <>
      {mutatingCount > 0 ? (
        <div className="global-saving-indicator">Saving changes...</div>
      ) : null}

      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.level}`}>
            <p>{toast.message}</p>
          </div>
        ))}
      </div>
    </>
  )
}
