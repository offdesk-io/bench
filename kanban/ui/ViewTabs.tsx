/* The top bar, Tenon's shared AppHeader and AccountMenu (@tiagopedras/tenon-v1
 * 1.2.0-next.1, the bar Binder wears): the bar on the page's own fill with a
 * line under it, the views as line tabs with the current one underlined, and a
 * small account menu (Appearance, and Sign out when signed in). Nothing of the
 * bar's look is kept here: its class lists, height and padding come from the
 * package, and so does --tenon-app-header-height, which it sets on :root. Bench
 * adds only what the page needs, the `tenon-app-header__tab` hook and
 * `data-view` on each tab link, for the tests and the phone's tab bar. It was
 * Bench's own copy of Binder's bar from 23 Dec 2026, Tenon's AppHeader from
 * 19 Nov 2026, and the view tabs alone, on SegmentedControl, from 26 Sep 2026,
 * which is why the file and the `ViewTabs` name are still what renderViewTabs()
 * in kanban/js/18-timeline.js mounts into #viewToggle: that script is untouched.
 *
 * The bar's other parts are still static HTML in index.html, because the
 * classic scripts bind them by id as they load, a script tag before this
 * bundle exists. They sit in #hdrStash until this first draws, and are then
 * moved, not copied, into the brand and actions slots, so every id, listener
 * and class the scripts set survives. React never renders into those two
 * slots, so a redraw leaves them alone.
 *
 * Tabs are plain links to the hash URLs the board already uses; the
 * `hashchange` listener in 25-archiving.js switches the view. `data-view`
 * stays on each link because the phone's tab bar clicks
 * `#viewToggle [data-view=...]`.
 */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { AccountMenu, AppHeader } from '@tiagopedras/tenon-v1/react'
import { APPEARANCES, setAppearance, useAppearance } from './appearance'
import { cn } from '@/lib/utils'

export interface ViewTabDef {
  id: string
  label?: string
  sep?: boolean
}

export interface ViewTabsProps {
  defs: ViewTabDef[]
  value: string
  /* Kept so renderViewTabs() need not change. Picking a view is a hash change
     now, which the board already listens to. */
  onPick?: (id: string) => void
}

/* A slot React leaves empty, which the page's own nodes are moved into. */
function Slot({ from, id }: { from: string; id: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const stash = document.getElementById('hdrStash')
    const src = stash && stash.querySelector(from)
    if (el && src) el.appendChild(src)
  }, [])
  return <div id={id} ref={ref} style={{ display: 'contents' }} />
}

/* Below 641px the bottom tab bar (.phtabs) carries the views, so the bar draws
   none of its own. Same edge as the phone chrome in board.css. */
const PHONE = '(max-width: 640px)'
function usePhone() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(PHONE).matches,
  )
}

export function ViewTabs({ defs, value }: ViewTabsProps) {
  const tabs = defs.filter(d => !d.sep)
  const phone = usePhone()
  /* The menu's name and Sign out show when the board has heard who is signed
     in (loadWhoami(), 21-datasets.js, un-hides #whoami and then redraws the
     view), so the Mac board, which has no /auth/ route, offers Appearance only
     and no button that 404s. Inside the OFFDESK OS the OS owns who you are and
     signing out, so there it is Appearance only too. */
  const who = document.getElementById('whoami')
  const framed = window.parent !== window
  const signedIn = !!who && !who.classList.contains('hidden') && !framed
  const name = signedIn ? document.getElementById('whoName')?.textContent?.trim() || undefined : undefined
  const theme = useAppearance()
  return (
    <AppHeader
      brand={<Slot from="#hdrBrand" id="hdrBrandSlot" />}
      tabs={phone ? undefined : tabs.map(d => ({ to: '#' + d.id, label: d.label ?? d.id, current: d.id === value }))}
      renderLink={({ tab, className, current, children }) => (
        <a href={tab.to} data-slot="app-header-tab" data-view={tab.to.slice(1)} className={cn('tenon-app-header__tab', className)} aria-current={current ? 'page' : undefined}>{children}</a>
      )}
      actions={
        <>
          <Slot from="#hdrActions" id="hdrActionsSlot" />
          <AccountMenu name={name} signOut={signedIn ? '/auth/logout' : undefined} theme={theme} themes={APPEARANCES} onTheme={setAppearance} />
        </>
      }
    />
  )
}
