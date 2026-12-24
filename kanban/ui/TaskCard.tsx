/* A task on the board: eyebrow, title, chips and a progress line, drawn as
 * Binder's ItemCard (web/src/components/ui/item-card.tsx in Binder), the card
 * on its Leads board, since 23 Dec 2026. It was Tenon's `Card` before.
 *
 * The markup is ItemCard's class lists and data-slot names written out here
 * rather than the part itself, because the card keeps Tenon's class names on
 * every part (`tenon-card`, `__head`, `__title`, `__tags`, `__body`): the
 * suites, the press-and-hold focus and pa's glow (24-autosave-watching.js)
 * find a card by them. With data-slot on the same element, Tenon 0's rules
 * for them step aside (vite.config.ts, board.css). The bucket's colour is
 * ItemCard's stripe down the left edge. Chips are Binder's tone badges, the
 * outlined ones its outline Badge, each still carrying Tenon's `tenon-tag` or
 * `tenon-pill` names for the same reason.
 *
 * `cardModel()` in 09-columns.js decides what a task says, and this draws it.
 * The pinned shapes in `test_board.mjs` (CARD_PARITY) are what this draws.
 *
 * The title arrives as the plain string from todo.md and Tenon's `Markdown`
 * draws it (InlineMd.tsx), links and `[placeholder]` markers included. It sits
 * in one span, which the test steps over.
 */
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, DragEvent, KeyboardEvent, PointerEvent } from 'react'
import type { PillTone, TagTone } from '@tiagopedras/tenon'
import { cn } from '@/lib/utils'
import { badgeVariants } from '@/components/ui/badge'
import { ToneBadge, type ToneBadgeVariant } from '@/components/ui/tone-badge'
import { InlineMd } from './InlineMd'
import { beginHold, endFocus, OWN_PRESS, RELEASE_MS } from './hold'

export interface Chip {
  /** One of Tenon's `Tag` tones — draws a Tenon `Tag`. Set instead of `cls`. */
  tone?: TagTone
  /** Tenon's `Pill`, the outlined chip, in this tone — for the chips that
   *  say what a task belongs to or waits for rather than a fact about it:
   *  the project, the theme, the start date and the lead. Set instead of `tone`. */
  pill?: PillTone
  /** With `pill`, makes the chip a link that opens in a new tab. A click or
   *  Enter on it does not open the card. The lead chip's Binder page. */
  href?: string
  /** With `pill`, one extra class the board styles on top (the project
   *  chip's hover, the start date's dashed border). Alone, the board's own
   *  `.tag` classes. */
  cls?: string
  text: string
  title?: string
  /** Set on the project chip, which opens the project rather than the card. */
  project?: string
  /** Raw `<svg>` markup for the small avatar drawn before the text — set on
   *  the delegated chip when `[to::]` names an agent (agentAvatarHTML(),
   *  core/avatar.js), '' or unset for a person. */
  avatarHTML?: string
  /** Draw the avatar alone (no text); `label` is its accessible name. */
  avatarOnly?: boolean
  label?: string
}

export type CardProgress = { kind: 'steps', done: number, total: number, pct: number }

/** Where an agent's run on the task stands, one line: "Personal family agent · waiting
 *  for you · 02:05". `tone` is running, queued, you or failed
 *  (agentRunStatus(), kanban/js/28-agent-runs.js). */
export interface CardRunStatus { text: string, tone: string, title?: string }

export interface TaskCardModel {
  id: string
  /** `done`, `waiting`, `backlog` or `todo`, plus `onething` for the headline and
   *  `selected` while it's held for a bulk action (state.selectedIds,
   *  02-state.js) — cardModel() decides all of these, this just draws them. */
  cls: string
  /** The title as written, inline Markdown and all. */
  title: string
  chips: Chip[]
  /** Urgent and due, drawn together in the row's own corner. */
  when: Chip[]
  progress: CardProgress | null
  /** Who wrote or last edited the card, drawn top right as plain text. */
  byline?: { text: string; title?: string } | null
  /** Null, or absent, for a task with no agent part open. */
  status?: CardRunStatus | null
}

export interface TaskCardProps {
  model: TaskCardModel
  /** The bucket's colour, for the stripe. */
  stripe: string
  /** The bucket's name, shown only when more than one bucket is on screen. */
  bucketLabel: string
  /** Muted text after the bucket's name, such as the column the card is in. */
  bucketAfter?: string
  draggable: boolean
  dragging: boolean
  /** A picture of the card rather than one to act on: no focus, no role, no
   *  handlers. The matrix's hover preview is one, and must not land in the tab
   *  order or take a click meant for whatever is under it. */
  static?: boolean
  /** `multi` is true when the click carried shift, cmd or ctrl — the board's
   *  cue to toggle the card into state.selectedIds instead of opening it (see
   *  the onOpen wiring in 18-timeline.js's renderBoard()). Plain Enter/Space
   *  never sets it: a bulk pick is a mouse gesture, not a keyboard one. */
  onOpen?: (id: string, multi?: boolean) => void
  onDragStart?: (e: DragEvent<HTMLElement>, id: string) => void
  onDragEnd?: (e: DragEvent<HTMLElement>, id: string) => void
  /** The card has been pressed and held for HOLD_MS without moving, and when
   *  that press ends. onCardHoldStart()/onCardHoldEnd() in 09-columns.js. */
  onHoldStart?: (id: string, el: HTMLElement) => void
  onHoldEnd?: (id: string, el: HTMLElement) => void
}

/* Tenon's tag tones as Binder's: the same names but for `soon`, which Tenon
   never had, and a tone neither knows falls back to neutral. */
const TONES = new Set<string>(['neutral', 'accent', 'success', 'warning', 'error', 'info', 'running', 'urgent', 'soon'])
const toneOf = (t: string): ToneBadgeVariant => (TONES.has(t) ? t : 'neutral') as ToneBadgeVariant

/* Exported for Overview's reference cards (OverviewBodies.tsx), which carry the same chips. */
export function ChipSpan({ c }: { c: Chip }) {
  const avatar = c.avatarHTML
    ? <span className="avatar" dangerouslySetInnerHTML={{ __html: c.avatarHTML }}
        {...(c.avatarOnly ? { role: 'img', 'aria-label': c.label || c.title } : {})} />
    : null
  if (c.tone) return (
    <ToneBadge variant={toneOf(c.tone)} className={`tenon-tag tenon-tag--${c.tone}`} title={c.title}>{avatar}{c.text}</ToneBadge>
  )
  /* The outlined chip, Binder's outline Badge. As a link it opens in a new
     tab, and stopPropagation keeps the click and the Enter key from reaching
     the card, whose handlers would open it. */
  const pill = c.pill && cn(badgeVariants({ variant: 'outline' }), 'tenon-pill', `tenon-pill--${c.pill}`,
    c.cls === 'startdate' && 'border-dashed text-muted-foreground', c.cls)
  if (pill && c.href) return (
    <a data-slot="badge" className={pill} href={c.href} target="_blank" rel="noopener noreferrer" title={c.title}
      onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>{avatar}{c.text}</a>
  )
  if (pill) return (
    <span data-slot="badge" className={pill} data-project={c.project} title={c.title}>{avatar}{c.text}</span>
  )
  return (
    <span className={c.cls} data-project={c.project} title={c.title}>{avatar}{c.text}</span>
  )
}

export function TaskCard(props: TaskCardProps) {
  const { model: m, stripe, bucketLabel, bucketAfter, draggable, dragging, onOpen, onDragStart, onDragEnd, onHoldStart, onHoldEnd } = props
  const still = !!props.static
  const [held, setHeld] = useState(false)
  // The 150ms after release, while the ring fades out.
  const [fading, setFading] = useState(false)
  const heldRef = useRef(false)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => { if (stop.current) stop.current() }, [])

  const press = (e: PointerEvent<HTMLElement>) => {
    if (still || e.pointerType !== 'mouse' || e.button !== 0) return
    if ((e.target as Element).closest(OWN_PRESS)) return
    const el = e.currentTarget
    stop.current = beginHold(e.clientX, e.clientY, {
      el,
      info: { kind: 'task', taskId: m.id },
      onStart: () => {
        heldRef.current = true
        setHeld(true)
        if (onHoldStart) onHoldStart(m.id, el)
      },
      onEnd: () => {
        heldRef.current = false
        stop.current = null
        setHeld(false)
        setFading(true)
        window.setTimeout(() => setFading(false), RELEASE_MS)
        if (onHoldEnd) onHoldEnd(m.id, el)
      },
    })
  }
  const open = (e: { metaKey?: boolean, ctrlKey?: boolean, shiftKey?: boolean }) => {
    if (onOpen) onOpen(m.id, !!(e.metaKey || e.ctrlKey || e.shiftKey))
  }
  const key = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open({}) }
  }

  const tags = (m.chips.length || m.when.length) ? (
    <div data-slot="item-card-tags" className="tenon-card__tags flex flex-wrap items-center gap-1.5">
      {m.chips.map((c, i) => <ChipSpan key={i} c={c} />)}
      {m.when.length ? (
        <span className="meta-when ml-auto flex items-center gap-1.5">{m.when.map((c, i) => <ChipSpan key={i} c={c} />)}</span>
      ) : null}
    </div>
  ) : null

  const byline = m.byline
    ? <span className="byline ml-auto min-w-0 truncate" title={m.byline.title}>{m.byline.text}</span>
    : null
  const eyebrow = (bucketLabel || byline) ? (
    <div data-slot="item-card-eyebrow" className="tenon-card__eyebrow flex items-center gap-1.5 text-xs text-muted-foreground">
      {bucketLabel ? <span className="bucket max-w-[70%] flex-none truncate text-[var(--card-accent)]">{bucketLabel}</span> : null}
      {bucketLabel && bucketAfter ? <span className="min-w-0 truncate">{'\u00b7 ' + bucketAfter}</span> : null}
      {byline}
    </div>
  ) : null

  const p = m.progress
  const s = m.status
  const prog = !p ? null : (
    <div className="prog mt-0 flex items-center gap-1.5">
      <span>{p.done + '/' + p.total + ' steps'}</span>
      <span className="bar h-[3px] flex-1 overflow-hidden bg-border"><i className="block h-full bg-success-border" style={{ width: p.pct + '%' }} /></span>
    </div>
  )
  const run = !s ? null : (
    <div className={'runline runline--' + s.tone + ' mt-0 flex min-w-0 items-center gap-1.5'} title={s.title || undefined}>{s.text}</div>
  )
  const body = !prog && !run ? null : (
    <div data-slot="item-card-meta" className="tenon-card__body flex flex-col gap-1 text-xs text-muted-foreground">{run}{prog}</div>
  )

  const draggableNow = still ? false : draggable
  return (
    <article
      data-slot="item-card"
      data-dragging={dragging ? '' : undefined}
      style={stripe ? ({ '--card-accent': stripe } as CSSProperties) : undefined}
      className={cn(
        'tenon-card relative flex flex-col gap-1.5 rounded-md bg-card p-3 text-xs text-card-foreground shadow-sm ring-1 ring-foreground/5 outline-none focus-visible:ring-3 focus-visible:ring-ring/30 dark:ring-foreground/10',
        stripe && "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[var(--card-accent)] before:content-['']",
        !still && 'cursor-pointer transition-shadow hover:ring-foreground/15',
        draggableNow && 'cursor-grab active:cursor-grabbing',
        'data-dragging:opacity-40',
        m.cls, dragging && 'dragging', held && 'is-held spot-on', fading && !held && 'is-releasing',
      )}
      draggable={draggableNow}
      tabIndex={still ? undefined : 0}
      role={still ? undefined : 'button'}
      data-id={m.id}
      onClick={still ? undefined : open}
      onKeyDown={still ? undefined : key}
      onPointerDown={still ? undefined : press}
      onDragStart={still || !onDragStart ? undefined : e => {
        // A drag out of a focused card ends the focus first: the page is shut
        // to the pointer while it lasts, and a drop zone could not be reached.
        if (heldRef.current) endFocus()
        onDragStart(e, m.id)
      }}
      onDragEnd={still || !onDragEnd ? undefined : e => onDragEnd(e, m.id)}
    >
      {eyebrow}
      <div data-slot="item-card-head" className="tenon-card__head flex min-w-0 items-baseline gap-2">
        <div data-slot="item-card-title" className="tenon-card__title m-0 min-w-0 text-[13px] leading-[1.3] font-medium">
          <InlineMd text={m.title} />
        </div>
      </div>
      {tags}
      {body}
    </article>
  )
}
