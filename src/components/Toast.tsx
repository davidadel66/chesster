import { useEffect } from 'react'

/** A message to toast. A new `id` shows it afresh, even with the same text. */
export interface ToastMessage {
  id: number
  text: string
}

const TOAST_MS = 4000

interface ToastProps {
  /** The message showing now (the head of the queue), if any. */
  toast: ToastMessage | null
  /** It has shown for about 4 s: the next one may take its place. Keep it stable (the timer restarts if it changes). */
  onDone: (id: number) => void
}

/**
 * A quiet toast: a polite live region, always in the DOM so screen readers announce what lands in it, that
 * shows `toast` for about 4 s. It enters with a short rise, static under reduced motion (App.css).
 */
export function Toast({ toast, onDone }: ToastProps) {
  return (
    <div className="toast-region" role="status" aria-live="polite" data-testid="toast-region">
      {toast && <ToastItem key={toast.id} id={toast.id} text={toast.text} onDone={onDone} />}
    </div>
  )
}

/** One message; keyed by its id, so each new message gets its own timer. */
function ToastItem({ id, text, onDone }: { id: number; text: string; onDone: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDone(id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [id, onDone])
  return (
    <div className="toast" data-testid="toast">
      {text}
    </div>
  )
}
