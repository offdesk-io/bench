/* The board: one `Column` per tier, each a stack of task cards.
 *
 * Until 19 Sep 2026 `renderBoard()` built this as one string, assigned it to
 * `#board`, and then went back over the result with `querySelectorAll` to give
 * every card and every column its handlers. Every handler is a prop now, so
 * nothing is found by selector after a paint, and the drop line and the
 * highlight under a dragged card are state in here rather than a `div` moved
 * about inside a tree it does not own.
 *
 * What stays in 18-timeline.js is everything that reads or writes the
 * document: `dropTask()`, `setSortMode()`, `openDrawer()`, `addTask()`. This
 * component only says when to call them. The dragging itself is Tenon's
 * `useCardDrag`: it reads the column and the place from the pointer, keeps a
 * ghost as tall as the card where it will land, and says where it was dropped.
 * `place` is how the board overrides the pointer's own answer: no ghost in a
 * sorted column (the order is worked out) and the top of Done, where a dropped
 * card is ticked and goes first. `counts` leaves out the cards of other
 * buckets, which a card is not ordered against.
 *
 * A column draws its first `limit` cards with Load more under them, and the
 * count in the head stays the whole column's (18-timeline.js keeps the limit).
 * A drag only reads the cards drawn, so a drop under the last one lands right
 * after it, above the hidden ones.
 *
 * The drop target is the whole column rather than its body, so the head is a
 * valid place to drop and puts the card at the top.
 *
 * Since 23 Dec 2026 the columns are Binder's (components/board-column.tsx)
 * and the head's controls are its ghost buttons with Remix icons. The ghost
 * carries the class `tenon-dropline`, which the suites find it by.
 */
import { useState } from 'react'
import { RiArrowUpDownLine, RiPencilLine } from '@remixicon/react'
import { Button } from '@/components/ui/button'
import { Textarea, useCardDrag } from '@tiagopedras/tenon-v1/react'
import { BoardColumn, BoardEmpty, ColumnAdd } from '@/components/board-column'
import { TaskCard, type TaskCardModel } from './TaskCard'

export interface BoardCard {
  model: TaskCardModel
  stripe: string
  bucketLabel: string
  draggable: boolean
}

/* A left-to-right run of colours as Binder's pipeline stages have (theme/board-looks.css
   holds the values): Backlog is its parked, To do its lead, Doing in conversation,
   Reviewing proposal sent and Done won. A column the owner added has none. */
const TIER_COLOUR: Record<string, string> = {
  Backlog: 'var(--stage-parked)', 'To do': 'var(--stage-lead)', Doing: 'var(--stage-in-conversation)',
  Reviewing: 'var(--stage-proposal-sent)', Done: 'var(--stage-won)',
}

export interface BoardColumn {
  /** The heading every lookup matches by, also written to `data-tier`. */
  tier: string
  /** What it is called on screen, which is not always the heading. */
  title: string
  className: string
  /** Null on the two columns with no sort toggle. */
  sort: 'priority' | 'manual' | null
  canEdit: boolean
  canAdd: boolean
  cards: BoardCard[]
  /** How many of `cards` are drawn; the rest wait behind Load more. */
  limit: number
  /** A board with no tasks: the column holds one input, and each line typed
   *  into it becomes a task. */
  intake?: { placeholder: string; onSubmit: (lines: string[]) => void }
}

export interface BoardViewProps {
  columns: BoardColumn[]
  /** A backup preview, or the demo: nothing can be dragged, added or renamed. */
  locked: boolean
  onOpen: (id: string) => void
  onDragStart: (id: string) => void
  onDragEnd: (id: string) => void
  onHoldStart?: (id: string, el: HTMLElement) => void
  onHoldEnd?: (id: string, el: HTMLElement) => void
  /** A card landed: in `to`, under the card `after` ('' for the top, null in a sorted column). */
  onDrop: (drop: { card: string, to: string, after: string | null }) => void
  /** Where the card will really land, given the pointer's own answer: a card id, '' for the top, null for no ghost. */
  place: (at: { card: string, to: string, after: string }) => string | null
  /** Whether `other` is a card `card` is ordered against. */
  counts: (other: string, card: string) => boolean
  onMore: (tier: string) => void
  onAdd: (tier: string) => void
  onEdit: (tier: string) => void
  onSort: (tier: string) => void
}

/* One textarea rather than an input, so a pasted list keeps its lines. Enter
   adds them, Shift+Enter starts another line. */
function Intake({ placeholder, onSubmit }: { placeholder: string; onSubmit: (lines: string[]) => void }) {
  const [text, setText] = useState('')
  const submit = () => {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    if (!lines.length) return
    setText('')
    onSubmit(lines)
  }
  return (
    <Textarea
      className="intake" rows={2} value={text} placeholder={placeholder} aria-label={placeholder}
      onChange={e => setText(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }}
    />
  )
}

export function BoardView(props: BoardViewProps) {
  const { columns, locked, onOpen, onDragStart, onDragEnd, onHoldStart, onHoldEnd, onDrop, place, counts, onMore, onAdd, onEdit, onSort } = props
  const drag = useCardDrag({ cardAttribute: 'data-id', onDrop, onStart: onDragStart, onEnd: onDragEnd, place, counts })

  return (
    <>
      {columns.map(col => {
        const priority = col.sort === 'priority'
        const hidden = Math.max(0, col.cards.length - col.limit)
        const cards = col.cards.slice(0, col.limit).map(c => (
          <TaskCard
            key={c.model.id}
            {...(locked ? {} : drag.cardProps(c.model.id, col.tier))}
            model={c.model}
            stripe={c.stripe}
            bucketLabel={c.bucketLabel}
            draggable={c.draggable && !locked}
            dragging={drag.dragging === c.model.id}
            onOpen={onOpen}
            onHoldStart={onHoldStart}
            onHoldEnd={onHoldEnd}
          />
        ))
        /* The ghost takes an empty column's words' place while a card is over it. */
        const shown = locked ? cards : drag.withGhost(col.tier, cards, 'tenon-dropline')
        const drop = locked ? {} : drag.columnProps(col.tier)
        const over = drag.over?.to === col.tier && !drag.over.refused

        const muted = /\b(donecol|waitcol)\b/.test(col.className)
        const colour = TIER_COLOUR[col.tier]
        return (
          <BoardColumn
            key={col.tier}
            title={col.title}
            className={col.className}
            data-tier={col.tier}
            muted={muted}
            colour={colour}
            drop={over ? 'accept' : undefined}
            extra={col.sort ? (
              <Button
                variant="ghost"
                size={priority ? 'xs' : 'icon-xs'}
                className={'sortbtn' + (priority ? ' on' : '')}
                data-sort={col.tier}
                aria-label={priority ? undefined : 'Sort by priority'}
                title={priority
                  ? 'Showing highest impact for the lightest lift first. Hand-reordering is off while this is on.'
                  : 'Showing your own order. Click to sort by impact against effort.'}
                onClick={() => onSort(col.tier)}
              >
                {priority ? 'by priority' : <RiArrowUpDownLine aria-hidden="true" />}
              </Button>
            ) : undefined}
            count={col.cards.length}
            action={col.canEdit ? (
              <Button
                variant="ghost"
                size="icon-xs"
                className="coledit shrink-0"
                data-editcol={col.tier}
                aria-label="Rename this column"
                title="Rename, reorder, add or remove columns"
                onClick={() => onEdit(col.tier)}
              >
                <RiPencilLine aria-hidden="true" />
              </Button>
            ) : undefined}
            bodyClassName={'drop' + (over ? ' over' : '')}
            footer={col.canAdd ? (
              <ColumnAdd className="addbtn" data-add={col.tier} aria-label={'Add task to ' + col.title} onClick={() => onAdd(col.tier)}>Add task</ColumnAdd>
            ) : undefined}
            {...drop}
          >
            {col.intake ? <Intake {...col.intake} /> : shown.length ? shown : <BoardEmpty>Nothing here</BoardEmpty>}
            {hidden ? (
              <Button variant="ghost" size="xs" className="loadmore w-full text-muted-foreground" data-more={col.tier}
                onClick={() => onMore(col.tier)}>
                Load more ({hidden})
              </Button>
            ) : null}
          </BoardColumn>
        )
      })}
    </>
  )
}
