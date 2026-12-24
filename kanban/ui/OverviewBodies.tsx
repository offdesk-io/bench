/* What is inside Overview's three reference panels and its Context column.
 *
 * Big rocks, This week and Quick wins each build a list of
 * blocks in 10-reference-sections.js and hand it over as data: a run of cards,
 * a group under a heading, a note about what was left out. This draws them.
 *
 * A card is drawn as Binder's ItemCard, the way the board's TaskCard is, since
 * 23 Dec 2026: ItemCard's class lists and data-slot names written out, with
 * Tenon's class names kept on its parts (`tenon-card`, `__head`, `__tick`,
 * `__eyebrow`, `__title`, `__tags`, `__dismiss`) and the board's `ref` class, for the
 * message underneath, which `capMsgCards()` measures as `.ref .msg` after the
 * paint. Inside Overview's sheet the OFFDESK theme draws the cards as rows of
 * their panel, a hairline between them (theme/overview-looks.css). The tick
 * box and the Dismiss and Not this week button call `refActions` in
 * 25-archiving.js, and stop their click there, as Tenon's Card did, so the
 * delegated listener on `#lists` never sees it. The title, Show them again and the
 * sort toggle are still attributes (`data-open`, `data-quickrestore`,
 * `data-quicksort`) read by the delegated listener on `#lists`, which also
 * serves the drawer and Plans, not React yet.
 *
 * The message, prompt, agenda and Jira notes under a card arrive as markup,
 * because the drawer draws the same notes with the same builders and the copy
 * and Claude buttons inside them are wired by that shared listener too.
 */
import { Fragment } from 'react'
import type { CSSProperties } from 'react'
import { Alert, Card, Pill, Tag } from '@tiagopedras/tenon'
import { cn } from '@/lib/utils'
import { BoardEmpty } from '@/components/board-column'
import { ChipSpan as TaskChip, type Chip } from './TaskCard'
import { InlineMd } from './InlineMd'

export interface RefModel {
  id: string
  /** The line of the sub-step this card is built from, or null for a task. */
  sub: number | null
  color: string
  done: boolean
  /** The title as written, inline Markdown and all. */
  title: string
  /** The bucket, named above the title as a board card names it. */
  bucket: string
  /** Parent and column after it, since the card is shown away from its own. */
  where: string
  chips: Chip[]
  /** Message, prompt, agenda or Jira note, as the drawer's own builders draw it. */
  bodyHTML: string
  /** Shows Not this week. */
  unweek: boolean
  /** The key that Dismiss writes, or null for no button. */
  quickDismiss: string | null
}

export type EmptyKind = 'week' | 'rocks' | 'quick'

export type RefBlock =
  | { kind: 'cards', cards: RefModel[] }
  | { kind: 'group', label: string, cards: RefModel[] }
  | { kind: 'warn', text: string }
  | { kind: 'held', parts: { n: number, text: string }[] }
  | { kind: 'more', hidden: number }
  | { kind: 'dismissed', n: number }
  | { kind: 'empty', which: EmptyKind }

function ChipSpan({ c }: { c: Chip }) {
  if (c.tone) return <Tag tone={c.tone} title={c.title}>{c.text}</Tag>
  if (c.pill) return <Pill tone={c.pill} className={c.cls} data-project={c.project} title={c.title}>{c.text}</Pill>
  return <span className={c.cls} data-project={c.project} title={c.title}>{c.text}</span>
}

/* What a card's controls do. RefCard stops a click on its tick box and its
   button there, so the delegated listener on `#lists` never sees them. The functions are `refActions` in 25-archiving.js. */
export interface RefActions {
  /** `sub` is the sub-step's line, or undefined for a task. */
  tick: (id: string, sub?: number) => void
  unweek: (id: string, sub?: number) => void
  dismissQuick: (key: string) => void
}

const DISMISS_TITLE = 'Dismiss this suggestion. Nothing about the task changes — it just stops showing here until you bring it back.'

export function RefCard({ m, on }: { m: RefModel, on: RefActions }) {
  const target = m.sub != null ? m.sub : undefined
  const dismiss = m.unweek
    ? { act: () => on.unweek(m.id, target), label: 'Not this week', title: 'Take this out of the week' }
    : m.quickDismiss != null
      ? { act: () => on.dismissQuick(m.quickDismiss as string), label: 'Dismiss', title: DISMISS_TITLE }
      : null
  return (
    <article
      data-slot="item-card"
      className={cn(
        'tenon-card ref relative flex min-w-0 flex-col gap-1.5 rounded-md bg-card p-4 text-sm text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10',
        /* The stripe version of the bucket mark (?cardmark=stripe); theme/board-looks.css takes it away in the dot version. */
        "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[var(--card-accent)] before:content-['']",
        m.done && 'done',
      )}
      style={{ ['--bc' as string]: m.color, ['--card-accent' as string]: m.color } as CSSProperties}
    >
      <div data-slot="item-card-eyebrow" className="refwhere tenon-card__eyebrow flex min-w-0 items-baseline gap-1.5 text-xs text-muted-foreground">
        <span className="bucket max-w-[70%] flex-none truncate text-[var(--card-accent)]">{m.bucket}</span>
        {m.where ? <span className="refrest min-w-0">{'\u00b7 ' + m.where}</span> : null}
      </div>
      <div data-slot="item-card-head" className="tenon-card__head flex min-w-0 items-start gap-2.5">
        <input
          type="checkbox"
          data-slot="item-card-tick"
          className="tenon-card__tick mt-0.5 size-4 flex-none accent-primary"
          checked={m.done}
          aria-label={m.done ? 'Mark as not done' : 'Mark as done'}
          onClick={e => e.stopPropagation()}
          onChange={() => on.tick(m.id, target)}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div data-slot="item-card-title" className="tenon-card__title m-0 min-w-0 text-sm leading-tight font-medium">
            <button
              className="reftitle"
              data-open={m.id}
              title="Open this task"
            ><InlineMd text={m.title} /></button>
          </div>
          {m.chips.length
            ? <div data-slot="item-card-tags" className="meta tenon-card__tags flex flex-wrap items-center gap-1.5">{m.chips.map((c, i) => <TaskChip key={i} c={c} />)}</div>
            : null}
          {m.bodyHTML ? <div className="refbody" dangerouslySetInnerHTML={{ __html: m.bodyHTML }} /> : null}
          {dismiss ? (
            <div data-slot="item-card-footer" className="flex">
              <button
                type="button"
                data-slot="item-card-dismiss"
                className="tenon-card__dismiss"
                title={dismiss.title}
                onClick={e => { e.stopPropagation(); dismiss.act() }}
              >{dismiss.label}</button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}

function Empty({ which }: { which: EmptyKind }) {
  switch (which) {
    case 'week': return <BoardEmpty>Nothing is tagged <code>week</code> yet.</BoardEmpty>
    case 'rocks': return <BoardEmpty>No high impact, L effort tasks.</BoardEmpty>
    case 'quick': return <BoardEmpty>Nothing small enough to clear in a gap.</BoardEmpty>
  }
}

export function RefSection({ blocks, on }: { blocks: RefBlock[], on: RefActions }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'cards':
            return <Fragment key={i}>{b.cards.map(c => <RefCard key={c.id + (c.sub ?? '')} m={c} on={on} />)}</Fragment>
          case 'group':
            return (
              <Fragment key={i}>
                <h4 className="refgroup">{b.label}</h4>
                {b.cards.map(c => <RefCard key={c.id + (c.sub ?? '')} m={c} on={on} />)}
              </Fragment>
            )
          case 'warn':
            return <Alert key={i} tone="warning" className="refwarn">{b.text}</Alert>
          case 'held':
            return (
              <p key={i} className="refheld">
                {'Left out: '}
                {b.parts.map((p, j) => (
                  <span key={j}>{j ? ' · ' : ''}<strong>{p.n}</strong> {p.text}</span>
                ))}
                {'.'}
              </p>
            )
          case 'more':
            return <p key={i} className="refmore">+{b.hidden} more not shown here {'—'} open the board to see the rest.</p>
          case 'dismissed':
            return (
              <p key={i} className="refmore">
                {b.n} dismissed. <button type="button" className="reflink" data-quickrestore>Show them again</button>
              </p>
            )
          case 'empty':
            return <Empty key={i} which={b.which} />
        }
      })}
    </>
  )
}

/* ---- Context ---- */

export interface ContextItem {
  textHTML: string
  chip: Chip | null
}
export interface ContextGroup {
  /** Null for what sits before the first heading, which is not collapsed. */
  title: string | null
  items: ContextItem[]
}

/* Standing facts, not tasks. A group with a heading folds behind it, since a
   dozen `###` sections are most of the column's length and only one is usually
   being read. Native <details>, left uncontrolled, so which ones he opened
   survives a redraw, which the string version lost every time. */
export function ContextBody({ groups }: { groups: ContextGroup[] }) {
  const items = (list: ContextItem[]) => list.map((it, i) => (
    <Card key={i} as="article" className="ref ctx">
      <div className="ctxtext" dangerouslySetInnerHTML={{ __html: it.textHTML }} />
      {it.chip ? <div className="meta"><ChipSpan c={it.chip} /></div> : null}
    </Card>
  ))
  return (
    <>
      {groups.map((g, i) => g.title
        ? <details key={i} className="ctxgroup"><summary>{g.title}</summary>{items(g.items)}</details>
        : <Fragment key={i}>{items(g.items)}</Fragment>)}
    </>
  )
}
