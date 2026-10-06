import { useEffect, useState } from 'react'

/** A message to toast. A new `id` shows it afresh, even with the same text. */
export interface ToastMessage {
  id: number
  text: string
}

const TOAST_MS = 4000

/**
 * A quiet toast: a polite live region, always in the DOM so screen readers announce what lands in it, that
 * shows `toast` for about 4 s. It enters with a short rise, static under reduced motion (App.css).
 */
export function Toast({ toast }: { toast: ToastMessage | null }) {
  return (
    <div className="toast-region" role="status" aria-live="polite" data-testid="toast-region">
      {toast && <ToastItem key={toast.id} text={toast.text} />}
    </div>
  )
}

/** One message; keyed by its id, so each new message gets its own timer. */
function ToastItem({ text }: { text: string }) {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), TOAST_MS)
    return () => clearTimeout(timer)
  }, [])
  return shown ? (
    <div className="toast" data-testid="toast">
      {text}
    </div>
  ) : null
}
