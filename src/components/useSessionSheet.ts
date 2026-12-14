import { useId, useState } from 'react'
import { usePhone } from './useWide'

/**
 * The session's sheet on a phone (ui-ux 19): whether it is open. It is a phone's only: a window grown past the phone
 * width closes it (its dialog goes without a close event), so nothing waits on a sheet that isn't there, and a
 * window narrowed again doesn't open it by itself.
 */
export function useSessionSheet() {
  const phone = usePhone()
  const [open, setOpen] = useState(false)
  if (open && !phone) setOpen(false)
  const id = useId()
  return { phone, open: open && phone, id, show: () => setOpen(true), hide: () => setOpen(false) }
}
