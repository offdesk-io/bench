/* What is inside Overview's four reference columns and its Context column.
 *
 * Big rocks, This week and Quick wins each build a list of
 * blocks in 10-reference-sections.js and hand it over as data: a run of cards,
 * a group under a heading, a note about what was left out. This draws them. A
 * card is Tenon's `Card` with the board's `ref` class kept on it, for the
 * message underneath, which `capMsgCards()` measures as `.ref .msg` after the
 * paint. The tick box, the dimming of a finished card and the Dismiss and
 * Not this week button are Card's own (`onDoneChange`, `done`, `onDismiss`),
 * calling `refActions` in 25-archiving.js. The title, Show them again and the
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
import { Alert, Card, ColumnEmpty, Pill, Tag } from '@tiagopedras/tenon'
import type { Chip } from './TaskCard'
import { InlineMd } from './InlineMd'

export interface RefModel {
  id: string
  /** The line of the sub-step this card is built from, or null for a task. */
  sub: number | null
  color: string
  done: boolean
  /** The title as written, inline Markdown and all. */
  title: string
  /** Bucket, parent and column, since the card is shown away from its own. */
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

/* What a card's controls do. They are props on Tenon's Card, which stops a click
   on its tick box and its buttons there, so the delegated listener on `#lists`
   never sees them. The functions are `refActions` in 25-archiving.js. */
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
    ? { onDismiss: () => on.unweek(m.id, target), dismissLabel: <span title="Take this out of the week">Not this week</span> }
    : m.quickDismiss != null
      ? { onDismiss: () => on.dismissQuick(m.quickDismiss as string), dismissLabel: <span title={DISMISS_TITLE}>Dismiss</span> }
      : {}
  return (
    <Card
      as="article"
      className="ref"
      accent={m.color}
      style={{ ['--bc' as string]: m.color } as CSSProperties}
      done={m.done}
      onDoneChange={() => on.tick(m.id, target)}
      doneLabel={m.done ? 'Mark as not done' : 'Mark as done'}
      title={
        <button
          className="reftitle"
          data-open={m.id}
          title="Open this task"
        ><InlineMd text={m.title} /></button>
      }
      {...dismiss}
    >
      <div className="refwhere">{m.where}</div>
      {m.chips.length ? <div className="meta">{m.chips.map((c, i) => <ChipSpan key={i} c={c} />)}</div> : null}
      {m.bodyHTML ? <div className="refbody" dangerouslySetInnerHTML={{ __html: m.bodyHTML }} /> : null}
    </Card>
  )
}

function Empty({ which }: { which: EmptyKind }) {
  switch (which) {
    case 'week': return <ColumnEmpty>Nothing is tagged <code>week</code> yet.</ColumnEmpty>
    case 'rocks': return <ColumnEmpty>No high impact, L effort tasks.</ColumnEmpty>
    case 'quick': return <ColumnEmpty>Nothing small enough to clear in a gap.</ColumnEmpty>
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
