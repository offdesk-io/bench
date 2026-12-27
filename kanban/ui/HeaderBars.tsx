/* The bars around the board, drawn by React since 1 Oct 2026: the headline,
 * the bucket and theme tab strips and the two filter chips.
 *
 * renderHeadline(), renderTabs(), renderThemeTabs(), renderScoreChip(),
 * renderAgentFilterChip() keep the orchestration: they work
 * out what each bar says from state and hand it over as props, and what a click
 * does comes back as a callback. These only draw. Class names, ids and the
 * `.on` / `.hidden` hooks are the strings' own, so board.css and the suites
 * that query them read it unchanged.
 *
 * Since 23 Dec 2026 the desktop bars are drawn with Binder's parts: the
 * headline's chips are its tone badges and Remove its button, and the bucket
 * strip and the chips beside it are its toggle chips, a strip drawn the way
 * Binder's FilterChips draws one (web/src/components/FilterChips.tsx), with
 * the count in a small grey cell. The bucket strip keeps Tenon's ToggleGroup
 * class names and attributes as hooks. The phone's chrome below is chunk 7's
 * and still Tenon's.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Modal, type TagTone } from '@tiagopedras/tenon'
import { RiArrowDownSLine } from '@remixicon/react'
import { FilterBar, SearchField, SegmentedToggles } from '@tiagopedras/tenon-v1/react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ToggleChip } from '@/components/ui/toggle-chip'
import { ToneBadge, type ToneBadgeVariant } from '@/components/ui/tone-badge'
import { InlineMd } from './InlineMd'
import { APPEARANCES, setAppearance, useAppearance } from './appearance'

export interface HeadlineChip { tone?: TagTone, text: string, title?: string, className?: string }

export interface HeadlineModel {
  title: string
  where: string
  chips: HeadlineChip[]
  age: string | null
  solved: boolean
}

/** The inside of `#headline`. The bar itself stays the page's, since it carries
 *  the open-the-task click, the key handling and the `.set` / `.hidden`
 *  classes, which are orchestration. `null` is the empty invitation. */
export function HeadlineBar({ model, onClear }: { model: HeadlineModel | null, onClear: () => void }) {
  if (!model) {
    return (
      <>
        <span className="hllabel" data-mono="">The one thing</span>
        <span className="hlempty">
          Nothing set. Drag a card here, or open a task and press <strong>Make this the headline</strong>.
        </span>
      </>
    )
  }
  return (
    <>
      <span className="hllabel" data-mono="">The one thing</span>
      <div className="hlmain">
        <div className="hltitle"><InlineMd text={model.title} /></div>
        <div className="hlmeta">
          <span className="hlwhere" data-mono="">{model.where}</span>
          {model.chips.map((c, i) => (
            <ToneBadge key={i} variant={(c.tone || 'neutral') as ToneBadgeVariant}
              className={cn('tenon-tag', `tenon-tag--${c.tone || 'neutral'}`, c.className)} title={c.title}>{c.text}</ToneBadge>
          ))}
        </div>
      </div>
      <div className="hlright">
        {model.age !== null && <span className="hlage">{model.age}</span>}
        {model.solved && <span className="hldone">solved — pick the next one</span>}
        <Button
          size="sm"
          variant="outline"
          className="hlclear"
          id="hlClear"
          onClick={e => { e.stopPropagation(); onClear() }}
        >Remove</Button>
      </div>
    </>
  )
}

export interface FilterTab {
  key: string
  label: string
  on: boolean
  title: string
  /** The bucket colour, for the dot. Absent on All. */
  color?: string
  /** The grey count. Absent on a theme. */
  count?: number
  className?: string
}

/** One strip of toggle chips, which only the Settings page's section tabs use
 *  now (its line look is in settings-looks.css). Each carries Tenon's ToggleGroup
 *  names and `data-value`. */
export function FilterTabs({ tabs, label, onToggle }: {
  tabs: FilterTab[]
  label: string
  onToggle: (key: string) => void
}) {
  return (
    <div role="group" aria-label={label} data-slot="filter-chips" className="tenon-toggle-group flex flex-wrap items-center gap-1">
      {tabs.map(t => (
        <ToggleChip
          key={t.key}
          pressed={t.on}
          data-value={t.key}
          title={t.title}
          className={cn('tenon-toggle-group__option gap-2', t.on && 'tenon-toggle-group__option--on', t.className)}
          style={t.color ? ({ '--tenon-toggle-colour': t.color } as CSSProperties) : undefined}
          onClick={() => onToggle(t.key)}
        >
          {t.color && <i data-slot="filter-chip-dot" className="tenon-toggle-group__dot size-2 flex-none rounded-full bg-[var(--tenon-toggle-colour)]" aria-hidden="true" />}
          {t.label}
          {t.count !== undefined && (
            <span data-slot="filter-chip-count" className="tenon-toggle-group__count min-w-[1.4em] bg-muted px-1 text-center text-xs font-medium text-muted-foreground tabular-nums">{t.count}</span>
          )}
        </ToggleChip>
      ))}
    </div>
  )
}

/** The bucket tabs and the theme tabs: Tenon's SegmentedToggles, several on at once.
 *  Each segment's button carries `data-value` (07-render-board.js and the suites
 *  find them by it) and `data-color`, which phoneBuckets() reads. The dot and the
 *  count are the package's `segment-dot` and `segment-count`. */
export function BucketToggles({ tabs, label, onToggle }: {
  tabs: FilterTab[]
  label: string
  onToggle: (key: string) => void
}) {
  return (
    <SegmentedToggles
      aria-label={label}
      className="tenon-toggle-group"
      values={tabs.filter(t => t.on).map(t => t.key)}
      onToggle={onToggle}
      options={tabs.map(t => ({
        value: t.key, label: t.label, color: t.color, count: t.count, title: t.title, 'data-color': t.color, 'data-slot': 'segment',
        className: cn('tenon-toggle-group__option', t.on && 'tenon-toggle-group__option--on', t.className),
      }))}
    />
  )
}

/* A node the page already has, moved in as it is, so the id and the handlers the
   classic scripts set on it survive. React never renders into it. */
function Hold({ node }: { node: HTMLElement | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (node && ref.current && node.parentElement !== ref.current) ref.current.appendChild(node) }, [node])
  return <div ref={ref} style={{ display: 'contents' }} />
}

/** The row under the top bar, Tenon's FilterBar on one row from 768px: the bucket
 *  strip, the edit pencil and the chips at the start, the page's own #q at the end.
 *  The strip, the pencil and the chips are still drawn by the scripts that own them
 *  (renderTabs(), renderFilterChips()) into their own hosts, which are moved in here
 *  once. #q is looked up once and the same element passed every time. */
export function BucketBarFrame() {
  const nodes = useRef<{ q: HTMLInputElement | null, strip: HTMLElement | null, edit: HTMLElement | null, chips: HTMLElement | null } | undefined>(undefined)
  if (!nodes.current) {
    const el = (id: string) => document.getElementById(id)
    nodes.current = { q: el('q') as HTMLInputElement | null, strip: el('bucketFilters'), edit: el('editBuckets'), chips: el('filterChips') }
  }
  const n = nodes.current
  return (
    <FilterBar
      oneRow
      start={<><Hold node={n.strip} /><Hold node={n.edit} /><Hold node={n.chips} /></>}
      search={<SearchField input={n.q} />}
    />
  )
}

export interface FilterChip {
  id: string, hidden: boolean, on: boolean, text: string, title: string, onClick: () => void
  /** A face before the text: the signed-in person's, on Mine. Markup from core/avatar.js. */
  avatarHTML?: string
}

/** The chips beside the bucket strip: how many are with an agent, and how many are yours. */
export function FilterChips({ chips }: { chips: FilterChip[] }) {
  return (
    <>
      {chips.map(c => (
        <ToggleChip
          key={c.id}
          id={c.id}
          pressed={c.on}
          hidden={c.hidden}
          title={c.title}
          onClick={c.onClick}
        >{c.avatarHTML ? <span className="chipface" dangerouslySetInnerHTML={{ __html: c.avatarHTML }} /> : null}{c.text}</ToggleChip>
      ))}
    </>
  )
}

/* ---------------------------------------------------------------------------
 * The phone's chrome, below 640px: a one-row top bar, a sticky filter row and
 * a bottom tab bar, with the sheets they open. Drawn at every width and hidden
 * by board.css above 640px, so there is no second breakpoint in here.
 *
 * Nothing in this half owns a behaviour. Every action comes back as a callback,
 * and renderPhoneChrome() (kanban/js/30-phone-chrome.js) answers each by
 * clicking the control the desktop header already has, so the two cannot drift.
 * Tenon has no bottom sheet, so a sheet is its Modal docked to the bottom edge
 * by board.css (.phonesheet): the focus trap, Escape and aria-modal come with
 * it, and the swipe down is added here.
 * ------------------------------------------------------------------------- */

export interface PhoneAction { id: string, label: string, disabled?: boolean, danger?: boolean, run: () => void }
export interface PhoneBoard { id: string, label: string, current: boolean }
export interface PhoneView { id: string, label: string }
export interface PhoneBucket { key: string, label: string, on: boolean, count?: number, colour?: string }
export interface PhoneToggle { id: string, label: string, on: boolean, disabled?: boolean, onClick: () => void }

export interface PhoneChromeProps {
  hidden: boolean
  /** The list's name in "Bench · <name>". Empty leaves the bare title. */
  board: string
  /** Read when the board sheet opens. Fewer than two means there is nothing to switch to. */
  boards: () => PhoneBoard[]
  onBoard: (id: string) => void
  /** The signed-in person's face, markup from core/avatar.js. Absent draws a plain one. */
  avatarHTML?: string
  accountName: string
  /** The account sheet's actions, read when it opens. */
  actions: () => PhoneAction[]
  /** The status line, "edited 2h ago", read when the account sheet opens. */
  status: () => string
  views: PhoneView[]
  view: string
  onView: (id: string) => void
  showFilters: boolean
  query: string
  onSearch: (q: string) => void
  /** The bucket strip as it stands, read at every render. */
  buckets: () => PhoneBucket[]
  onBucket: (key: string) => void
  /** The mine toggle, then the buckets editor. */
  toggles: () => PhoneToggle[]
  onEditBuckets: (() => void) | null
}

const VIEW_ICONS: Record<string, ReactNode> = {
  overview: <path d="M4 5h7v6H4zM13 5h7v3h-7zM13 10h7v9h-7zM4 13h7v6H4z" />,
  board: <path d="M4 4h4.5v16H4zM9.75 4h4.5v10h-4.5zM15.5 4H20v13h-4.5z" />,
  matrix: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  timeline: <path d="M4 7h10v3H4zM8 12h12v3H8zM6 17h8v3H6z" />,
  projects: <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />,
  agents: <path d="M12 3a3 3 0 0 1 3 3v1h2a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2V6a3 3 0 0 1 3-3zM9.5 12a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm5 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />,
}
function Icon({ children }: { children: ReactNode }) {
  return <svg className="phicon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{children}</svg>
}

/** A bottom sheet: Tenon's Modal, docked by board.css. A swipe down on the
 *  body closes it, unless the list inside has been scrolled. */
function Sheet({ title, subtitle, onClose, children }: {
  title: string, subtitle?: string, onClose: () => void, children: ReactNode
}) {
  const from = useRef<number | null>(null)
  const dy = useRef(0)
  return (
    <Modal open onClose={onClose} title={title} subtitle={subtitle} size="sm" className="phonesheet">
      <div
        className="phonesheet__inner"
        onTouchStart={e => {
          const body = e.currentTarget.parentElement
          from.current = body && body.scrollTop > 0 ? null : e.touches[0].clientY
          dy.current = 0
        }}
        onTouchMove={e => { if (from.current !== null) dy.current = e.touches[0].clientY - from.current }}
        onTouchEnd={() => { if (from.current !== null && dy.current > 60) onClose(); from.current = null }}
      >
        <div className="phonesheet__grip" aria-hidden="true" />
        {children}
      </div>
    </Modal>
  )
}

/* The "bench." wordmark of the desktop bar, drawn again at the same size: the phone's top bar is the same brand,
   not the word in a bold face. Falls back to the word where the mark is not in the page. */
function PhoneBrand() {
  const mark = document.querySelector('svg.wordmark')?.outerHTML
  return mark
    ? <span className="phbrand"><span dangerouslySetInnerHTML={{ __html: mark }} aria-hidden="true" /><span className="sr-only">Bench</span></span>
    : <span className="phbrand">Bench</span>
}

type SheetName = 'board' | 'account' | 'bucket' | 'filters' | null

export function PhoneChrome(p: PhoneChromeProps) {
  const [sheet, setSheet] = useState<SheetName>(null)
  const [searching, setSearching] = useState(false)
const appearance = useAppearance()
  if (p.hidden) return null
  const close = () => setSheet(null)
  /* Sheets close before the action runs, so the modal an action opens (Settings,
     Backups) is not fought over by this one handing focus back to its opener. */
  const then = (run: () => void) => () => { close(); window.setTimeout(run, 40) }

  const buckets = p.buckets()
  const all = buckets.find(b => b.key === '__all__')
  const picked = buckets.filter(b => b.on && b.key !== '__all__')
  const bucketLabel = !picked.length
    ? 'All' + (all && all.count !== undefined ? ' · ' + all.count : '')
    : picked.length === 1
      ? picked[0].label + (picked[0].count !== undefined ? ' · ' + picked[0].count : '')
      : picked.length + ' buckets'
  const toggles = p.toggles()
  const active = toggles.filter(t => t.on).length
  const boards = sheet === 'board' ? p.boards() : []

  return (
    <>
      <div className="phtop" id="phTop">
        {p.board ? (
          <button type="button" className="phboard" id="phBoard" aria-haspopup="dialog" onClick={() => setSheet('board')}>
            <PhoneBrand /><span className="phdot" aria-hidden="true">·</span>
            <span className="phname">{p.board}</span><span aria-hidden="true">▾</span>
          </button>
        ) : <PhoneBrand />}
        <button type="button" className="phavatar gap-0.5 px-2" id="phAvatar" aria-haspopup="dialog"
                aria-label={'Account and options' + (p.accountName ? ', ' + p.accountName : '')}
                onClick={() => setSheet('account')}>
          {p.avatarHTML
            ? <span dangerouslySetInnerHTML={{ __html: p.avatarHTML }} />
            : <Icon><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5z" /></Icon>}
          <RiArrowDownSLine aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </button>
      </div>

      {p.showFilters && (
        <div className={'phfilters' + (searching ? ' searching' : '')} id="phFilters">
          {searching ? (
            <>
              <input type="search" id="phSearch" className="phsearch" placeholder="Filter tasks…"
                     aria-label="Filter tasks" autoFocus value={p.query}
                     onChange={e => p.onSearch(e.target.value)} />
              <button type="button" className="phcancel" id="phCancel"
                      onClick={() => { p.onSearch(''); setSearching(false) }}>Cancel</button>
            </>
          ) : (
            <>
              <button type="button" className={'phiconbtn' + (p.query ? ' on' : '')} id="phSearchBtn"
                      aria-label={p.query ? 'Filter tasks, filtering for ' + p.query : 'Filter tasks'}
                      onClick={() => setSearching(true)}>
                <Icon><path d="M10.5 4a6.5 6.5 0 1 0 4 11.6l4.4 4.4 1.4-1.4-4.4-4.4A6.5 6.5 0 0 0 10.5 4zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z" /></Icon>
              </button>
              <button type="button" className="phbucket" id="phBucket" aria-haspopup="dialog" onClick={() => setSheet('bucket')}>
                <span>{bucketLabel}</span><span aria-hidden="true">▾</span>
              </button>
              <button type="button" className="phfilterbtn" id="phFilterBtn" aria-haspopup="dialog" onClick={() => setSheet('filters')}>
                <span>Filters</span>
                {active > 0 && <span className="phbadge" aria-label={active + ' active'}>{active}</span>}
              </button>
            </>
          )}
        </div>
      )}

      <nav className="phtabs" id="phTabs" aria-label="Views">
        {p.views.map(v => (
          <button key={v.id} type="button" className={'phtab' + (v.id === p.view ? ' on' : '')} data-view={v.id}
                  aria-current={v.id === p.view ? 'page' : undefined} onClick={() => p.onView(v.id)}>
            <Icon>{VIEW_ICONS[v.id] || VIEW_ICONS.board}</Icon>
            <span>{v.label}</span>
          </button>
        ))}
      </nav>

      {sheet === 'board' && (
        <Sheet title="Switch list" onClose={close}>
          <div className="phrows">
            {boards.map(b => (
              <button key={b.id} type="button" className="phrow" data-board={b.id}
                      aria-current={b.current ? 'true' : undefined}
                      onClick={b.current ? close : then(() => p.onBoard(b.id))}>
                <span>{b.label}</span>{b.current && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'account' && (
        <Sheet title={p.accountName || 'Bench'} subtitle={p.status()} onClose={close}>
          <div className="phrows" data-phone-appearance>
            <div className="phsection">Appearance</div>
            {APPEARANCES.flat().map(a => (
              <button key={a.value} type="button" className="phrow" data-appearance={a.value}
                      aria-current={a.value === appearance ? 'true' : undefined}
                      onClick={() => setAppearance(a.value)}>
                <span>{a.name}</span>{a.value === appearance && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
          <div className="phrows">
            {p.actions().map(a => (
              <button key={a.id} type="button" className={'phrow' + (a.danger ? ' danger' : '')} data-action={a.id}
                      disabled={a.disabled} onClick={then(a.run)}>{a.label}</button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'bucket' && (
        <Sheet title="Buckets" onClose={close}>
          <div className="phrows">
            {buckets.map(b => (
              <button key={b.key} type="button" className="phrow" data-bucket={b.key}
                      aria-current={b.on ? 'true' : undefined} onClick={() => p.onBucket(b.key)}>
                {b.colour ? <i className="phdotc" style={{ background: b.colour }} aria-hidden="true" /> : <i className="phdotc none" aria-hidden="true" />}
                <span className="phlabel">{b.label}</span>
                {b.count !== undefined && <span className="phcount">{b.count}</span>}
                <span className="phtick" aria-hidden="true">{b.on ? '✓' : ''}</span>
              </button>
            ))}
          </div>
          <button type="button" className="phdone" onClick={close}>Done</button>
        </Sheet>
      )}

      {sheet === 'filters' && (
        <Sheet title="Filters" onClose={close}>
          <div className="phrows">
            {toggles.map(t => (
              <button key={t.id} type="button" className="phrow" data-filter={t.id} aria-pressed={t.on}
                      disabled={t.disabled} onClick={t.onClick}>
                <span className="phlabel">{t.label}</span><span className="phtick" aria-hidden="true">{t.on ? '✓' : ''}</span>
              </button>
            ))}
            {p.onEditBuckets && (
              <button type="button" className="phrow" data-filter="edit-buckets" onClick={then(p.onEditBuckets)}>
                <span className="phlabel">Edit buckets</span>
              </button>
            )}
          </div>
          <button type="button" className="phdone" onClick={close}>Done</button>
        </Sheet>
      )}
    </>
  )
}
