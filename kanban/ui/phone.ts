/* The width below which the bottom tab bar carries the views and the top bar
 * draws none of its own, the same edge as the phone chrome in board.css. One
 * definition for everything that has to agree with it: the top bar's tabs, and
 * whether Ask Julia is a tab in the bottom bar or a floating button. */
import { useSyncExternalStore } from 'react'

export const PHONE = '(max-width: 640px)'

export function usePhone() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(PHONE).matches,
  )
}
