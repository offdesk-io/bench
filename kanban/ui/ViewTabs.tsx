/* The top bar, Binder's app header (web/src/components/ui/app-header.tsx in
 * Binder) since 23 Dec 2026: the bar on the page's own fill with a line under
 * it, the views as line tabs with the current one underlined, and a small
 * account menu (Appearance, and Sign out when signed in; components/AccountMenu.tsx,
 * Binder's). The class lists are Binder's. The tenon-app-header names
 * stay on each part as hooks, for the tests and board.css. The bar carries
 * data-slot, so Tenon 0's rules for it step aside (vite.config.ts), and it
 * keeps Tenon's height (--tenon-app-header-height) by name, which the sticky
 * filter row under it is offset by. It was Tenon's AppHeader from 19 Nov 2026, and the
 * view tabs alone, on SegmentedControl, from 26 Sep 2026, which is why the
 * file and the `ViewTabs` name are still what renderViewTabs() in
 * kanban/js/18-timeline.js mounts into #viewToggle: that script is untouched.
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
import { useLayoutEffect, useRef } from 'react'
import { AccountMenu } from '@/components/AccountMenu'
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

/* Binder's tab, with Tenon 0's pill taken off the same link: its fill, its
   padding and corners, and the raised fill on the current tab. */
const TAB = cn(
  'relative inline-flex h-[calc(100%-1px)] items-center justify-center px-3 text-sm font-medium whitespace-nowrap text-foreground/60 no-underline transition-colors outline-none',
  'hover:text-foreground hover:no-underline focus-visible:rounded-2xl focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:text-muted-foreground dark:hover:text-foreground',
  'aria-[current=page]:text-foreground',
  'after:absolute after:inset-x-0 after:bottom-[-5px] after:h-0.5 after:bg-foreground after:opacity-0 after:transition-opacity aria-[current=page]:after:opacity-100',
  'rounded-none py-0 font-sans aria-[current=page]:bg-transparent aria-[current=page]:shadow-none',
)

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

export function ViewTabs({ defs, value }: ViewTabsProps) {
  const tabs = defs.filter(d => !d.sep)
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
    <header
      data-slot="app-header"
      className="tenon-app-header sticky top-0 z-20 flex min-h-[var(--tenon-app-header-height)] flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background px-4 py-2 text-sm text-foreground md:flex-nowrap"
    >
      <div className="tenon-app-header__brand flex shrink-0 items-center [&_a]:flex">
        <Slot from="#hdrBrand" id="hdrBrandSlot" />
      </div>
      <nav aria-label="Main" className="min-w-0 overflow-x-auto md:flex-1">
        <ul className="tenon-app-header__tabs m-0 flex h-8 w-max list-none items-center gap-1 rounded-none bg-transparent p-[3px]">
          {tabs.map(d => (
            <li key={d.id} className="h-full">
              <a
                href={'#' + d.id}
                className={cn('tenon-app-header__tab', TAB)}
                data-view={d.id}
                aria-current={d.id === value ? 'page' : undefined}
              >
                {d.label ?? d.id}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="tenon-app-header__actions ml-auto flex items-center gap-2">
        <Slot from="#hdrActions" id="hdrActionsSlot" />
        <AccountMenu name={name} signOut={signedIn} theme={theme} themes={APPEARANCES} onTheme={setAppearance} />
      </div>
    </header>
  )
}
