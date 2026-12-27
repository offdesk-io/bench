/* The board's Appearance, the one setting the account menu (and the phone's
 * account sheet) offers. It is data-theme on <html>, which the script at the
 * top of index.html turns into Tenon 1's classes and js/00-os-appearance.js
 * also sets, from ?theme= and from the OFFDESK OS. A choice made here is kept
 * on the device (localStorage) and read back by that script on the next load,
 * before anything paints; ?theme= and the OS's messages are applied after it,
 * so they still win when they arrive, and they are not saved.
 * "System" is the OFFDESK pair following the computer; the last three are
 * fallbacks. */
import { useEffect, useState } from 'react'

export type Appearance = 'system' | 'offdesk' | 'offdesk-dark' | 'light' | 'dark' | '1984'

export const APPEARANCES: { value: Appearance; name: string }[][] = [
  [{ value: 'system', name: 'System' }, { value: 'offdesk', name: 'OFFDESK light' }, { value: 'offdesk-dark', name: 'OFFDESK dark' }],
  [{ value: 'light', name: 'Light' }, { value: 'dark', name: 'Dark' }, { value: '1984', name: '1984' }],
]

export const APPEARANCE_KEY = 'bench-appearance'

const VALID = APPEARANCES.flat().map(a => a.value)

export function currentAppearance(): Appearance {
  const v = document.documentElement.getAttribute('data-theme') as Appearance | null
  return v && VALID.includes(v) ? v : 'system'
}

export function setAppearance(value: Appearance) {
  const root = document.documentElement
  if (value === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', value)
  try { localStorage.setItem(APPEARANCE_KEY, value) } catch { /* private mode: it holds for this load only */ }
}

/* The current value, kept in step with whoever else changes data-theme (the OS). */
export function useAppearance(): Appearance {
  const [value, setValue] = useState<Appearance>(currentAppearance)
  useEffect(() => {
    const mo = new MutationObserver(() => setValue(currentAppearance()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    setValue(currentAppearance())
    return () => mo.disconnect()
  }, [])
  return value
}
