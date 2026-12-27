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
 * component only says when to call them. `onZoneOver` is the one that has to
 * answer, because the drop line's place depends on where the other cards
 * are on screen, which only the board can measure: it returns the id of the
 * card the line sits under, an empty string for the top of the column, or null
 * when there is nowhere to point (a sorted column, where the order is worked
 * out, and a sub-step drag, which is not a card).
 *
 * The drop target is the whole column rather than its body, as it was on
 * Tenon's `Column`. That makes the head a valid place to drop, and puts the
 * card at the top when it is.
 *
 * Since 23 Dec 2026 the columns are Binder's (components/board-column.tsx)
 * and the head's controls are its ghost buttons with Remix icons. The drop
 * line is still Tenon's DropLine, which the suites find by its bare class.
 */
import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { RiArrowUpDownLine, RiPencilLine } from '@remixicon/react'
import { DropLine } from '@tiagopedras/tenon'
import { Button } from '@/components/ui/button'
import { Textarea } from '@tiagopedras/tenon-v1/react'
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
  /** A board with no tasks: the column holds one input, and each line typed
   *  into it becomes a task. */
  intake?: { placeholder: string; onSubmit: (lines: string[]) => void }
}

export interface BoardViewProps {
  columns: BoardColumn[]
  /** A backup preview, or the demo: nothing can be dragged, added or renamed. */
  locked: boolean
  onOpen: (id: string) => void
  onDragStart: (e: DragEvent<HTMLElement>, id: string) => void
  onDragEnd: (e: DragEvent<HTMLElement>, id: string) => void
  onHoldStart?: (id: string, el: HTMLElement) => void
  onHoldEnd?: (id: string, el: HTMLElement) => void
  onZoneOver: (e: DragEvent<HTMLElement>, tier: string) => string | null
  onZoneDrop: (e: DragEvent<HTMLElement>, tier: string) => void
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
  const { columns, locked, onOpen, onDragStart, onDragEnd, onHoldStart, onHoldEnd, onZoneOver, onZoneDrop, onAdd, onEdit, onSort } = props
  /* Which column the pointer is over, where its drop line sits, and which card
     is being carried. All three are gone the moment the drag ends. */
  const [over, setOver] = useState<string | null>(null)
  const [line, setLine] = useState<{ tier: string, after: string } | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  const clear = () => { setOver(null); setLine(null) }
  /* The drop is the real end of the drag, not dragend — dropTask() re-renders
     the board (refreshView()), and if that re-render lands before the browser
     fires dragend on the original element, the card has already moved to a
     different column's DOM subtree and dragend never reaches it, leaving
     dragging stuck on an id that no longer needs it. */
  const clearAll = () => { cancelFade(); clear(); setDragging(null) }
  /* The fade waits a frame (below). A drag that ends inside that frame must
     not have it land afterwards and leave the card faded for good. */
  const fade = useRef(0)
  const cancelFade = () => { cancelAnimationFrame(fade.current); fade.current = 0 }

  return (
    <>
      {columns.map(col => {
        const priority = col.sort === 'priority'
        const cards = col.cards.map(c => (
          <TaskCard
            key={c.model.id}
            model={c.model}
            stripe={c.stripe}
            bucketLabel={c.bucketLabel}
            draggable={c.draggable}
            dragging={dragging === c.model.id}
            onOpen={onOpen}
            onHoldStart={onHoldStart}
            onHoldEnd={onHoldEnd}
            onDragStart={(e, id) => {
              onDragStart(e, id)
              /* After the browser has taken its drag image: fading the card in
                 the handler would fade the picture of it too. */
              cancelFade()
              fade.current = requestAnimationFrame(() => { fade.current = 0; setDragging(id) })
            }}
            onDragEnd={(e, id) => { cancelFade(); setDragging(null); clear(); onDragEnd(e, id) }}
          />
        ))
        if (line && line.tier === col.tier) {
          const at = line.after ? cards.findIndex(c => c.key === line.after) + 1 : 0
          cards.splice(at, 0, <DropLine key="dropline" />)
        }

        const drop = locked ? {} : {
          /* The browser accepts a drop on whatever element is under the pointer when the button goes up, and an
             element only counts once its dragenter was cancelled. The line going in moves the card under the pointer,
             so a quick drop lands on an element that has had no dragover yet: without this it is refused and the card
             snaps back. */
          onDragEnter: (e: DragEvent<HTMLElement>) => { e.preventDefault() },
          onDragOver: (e: DragEvent<HTMLElement>) => {
            const after = onZoneOver(e, col.tier)
            setOver(col.tier)
            setLine(after === null ? null : { tier: col.tier, after })
          },
          /* Moving onto a card inside the column counts as leaving it in most
             browsers, so look at where the pointer actually went. */
          onDragLeave: (e: DragEvent<HTMLElement>) => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return
            clear()
          },
          onDrop: (e: DragEvent<HTMLElement>) => { clearAll(); onZoneDrop(e, col.tier) },
        }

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
            drop={over === col.tier ? 'accept' : undefined}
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
            bodyClassName={'drop' + (over === col.tier ? ' over' : '')}
            footer={col.canAdd ? (
              <ColumnAdd className="addbtn" data-add={col.tier} aria-label={'Add task to ' + col.title} onClick={() => onAdd(col.tier)}>Add task</ColumnAdd>
            ) : undefined}
            {...drop}
          >
            {col.intake ? <Intake {...col.intake} /> : col.cards.length ? cards : <BoardEmpty>Nothing here</BoardEmpty>}
          </BoardColumn>
        )
      })}
    </>
  )
}
