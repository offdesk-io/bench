/* The Matrix's second column: every task that waits on another, with what it
 * waits on drawn beside it.
 *
 * `chainSection()` in 10-reference-sections.js still works out which tasks are
 * blocked, ranks them by what is riding on them and finds each blocker; this
 * draws the answer. Each ticket is drawn as Binder's ItemCard, as the board's
 * cards are since 23 Dec 2026, keeping Tenon's `tenon-card` and the board's
 * `chaincard` class, which the drawer's own blockers share (19-drawer.js).
 * The Matrix's look for them is in theme/overview-looks.css, under `.mview`,
 * so the drawer keeps its own. A click on a ticket opens the task through the
 * `data-open` attribute, which one delegated listener on `#lists` reads.
 */
import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { BoardEmpty } from '@/components/board-column'
import { InlineMd } from './InlineMd'

export interface ChainTicket {
  /** Absent on a blocker whose slug names no task. */
  id?: string
  slug?: string
  color: string
  /** The title as written, inline Markdown and all. */
  title: string
  /** The bucket, above the title as a board card names it, then the column after it. */
  bucket: string
  where: string
  done: boolean
}

export interface ChainEntry {
  target: ChainTicket
  /** What it waits on, in the order the task lists them. */
  blockers: ChainTicket[]
  /** A blocker here carries more weight than the task itself. */
  holdsHigher: boolean
}

function Ticket({ t, role }: { t: ChainTicket, role: 'dep' | 'target' }) {
  const missing = !t.id
  return (
    <div
      data-slot="item-card"
      className={cn(
        'tenon-card chaincard flex min-w-0 flex-col gap-0.5 rounded-md border-0 bg-card px-3 py-2.5 text-sm text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10',
        /* The stripe version of the bucket mark, as on RefCard. */
        !missing && "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[var(--card-accent)] before:content-['']",
        role, missing && 'missing bg-destructive/10 ring-destructive/30', t.done && 'done',
        role === 'target' && 'shadow-none ring-0',
        !missing && role === 'dep' && 'cursor-pointer hover:ring-foreground/20',
      )}
      style={{ ['--bc' as string]: t.color, ['--card-accent' as string]: t.color } as CSSProperties}
      data-open={t.id}
      title={missing ? 'No task carries this slug' : 'Open this task'}
    >
      {missing ? (
        <span className="chaintitle">{'#' + t.slug + ' missing'}</span>
      ) : (
        <>
          <div data-slot="item-card-eyebrow" className="chainwhere tenon-card__eyebrow flex min-w-0 items-baseline gap-1.5 text-xs text-muted-foreground">
            <span className="bucket max-w-[70%] flex-none truncate text-[var(--card-accent)]">{t.bucket}</span>
            {t.where ? <span className="min-w-0">{'\u00b7 ' + t.where}</span> : null}
          </div>
          <span data-slot="item-card-title" className="chaintitle font-medium">
            <InlineMd text={t.title} />
            {t.done ? ' \u2713' : ''}
          </span>
        </>
      )}
    </div>
  )
}

export function ChainBody({ entries }: { entries: ChainEntry[] }) {
  if (!entries.length) {
    return <BoardEmpty>Nothing carries a <code>blocked-by:</code> tag.</BoardEmpty>
  }
  return (
    <>
      {entries.map(e => (
        <div key={e.target.id} className="chainitem">
          <div className="chainrow">
            <div className="chainfrom">
              {e.blockers.map((b, i) => (
                <div key={(b.id || b.slug || '') + i} className="chaindep">
                  <Ticket t={b} role="dep" />
                  <span className="chainarrow" aria-hidden="true">{'→'}</span>
                </div>
              ))}
            </div>
            <Ticket t={e.target} role="target" />
          </div>
          {e.holdsHigher ? <div className="chainholds">Holds up higher impact work</div> : null}
        </div>
      ))}
    </>
  )
}
