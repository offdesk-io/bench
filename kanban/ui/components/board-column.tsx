import * as React from 'react'
import { RiAddLine } from '@remixicon/react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

/* One column of the board, its foot's Add button and what an empty column
 * says, drawn as Binder's board draws them (web/src/components/ui/board.tsx in
 * Binder): the same class lists and the same data-slot names, so the theme's
 * rules for Binder's board reach Bench's too (theme/board-looks.css).
 *
 * What differs is what Bench keeps of its own. Tenon's class names stay on
 * every part (`tenon-column`, `tenon-column__head`, `__count`, `__body`,
 * `tenon-column-empty`), because the suites and kanban/js find the board by
 * them; with data-slot on the same element Tenon 0's rules for them step
 * aside (vite.config.ts, board.css). The column has no width of its own: the
 * board is a grid that sizes them (`.board` in board.css), which is also what
 * makes a phone swipe one column at a time. Dragging stays the board's
 * (BoardView.tsx, 18-timeline.js), so a column only says whether it is being
 * dropped on. There is no fold.
 */

/*! The column and its head are drawn after @ilinxa/kanban-board 0.6.1
 * (github.com/ilinxa/pro-ui), by way of Binder's board.tsx. Its licence is in
 * board.LICENSE beside this file.
 *
 * @license MIT
 * Copyright (c) 2026 Ilinxa
 */

interface BoardColumnProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  title: React.ReactNode
  titleAs?: React.ElementType
  count?: number
  /** Beside the count: the column's sort toggle. */
  extra?: React.ReactNode
  /** In the head's far corner, where Binder keeps its fold: the column's pencil. */
  action?: React.ReactNode
  /** The colour of the column's line. Unset, the line is the theme's own. */
  colour?: string
  /** A column whose cards are put away or waiting: its title steps back. */
  muted?: boolean
  footer?: React.ReactNode
  /** Something is being dragged over it. */
  drop?: 'accept'
  bodyClassName?: string
  bodyProps?: React.HTMLAttributes<HTMLDivElement>
}

function BoardColumn({
  title, titleAs: Title = 'h2', count, extra, action, colour, muted, footer, drop, bodyClassName, bodyProps,
  className, style, children, ...props
}: BoardColumnProps) {
  // --column-colour is the same colour, for a theme that marks the column another way.
  const line = colour ? ({ borderInlineStartColor: colour, '--column-colour': colour, ...style } as React.CSSProperties) : style
  return (
    <section
      data-slot="board-column"
      data-drop={drop}
      style={line}
      className={cn(
        'tenon-column flex min-w-0 flex-col rounded-md border-y border-s-4 border-e border-border bg-card/40',
        className,
      )}
      {...props}
    >
      <div data-slot="board-column-head" className="tenon-column__head flex items-center gap-1 px-2.5 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Title className={cn('tenon-column__title m-0 truncate text-sm font-medium', muted ? 'text-muted-foreground' : 'text-foreground')}>
            {title}
          </Title>
          {count != null && (
            <span data-slot="board-count" data-count-unit={count === 1 ? 'task' : 'tasks'}
              className="tenon-column__count shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
              {count}
            </span>
          )}
          {extra != null && <span data-slot="board-total" className="ml-auto flex shrink-0 items-center">{extra}</span>}
        </div>
        {action}
      </div>
      <div
        {...bodyProps}
        data-slot="board-column-body"
        className={cn(
          'tenon-column__body mx-1.5 mb-1.5 flex min-h-12 flex-1 flex-col gap-2 rounded-sm p-1.5 transition-colors',
          drop === 'accept' && 'bg-accent/40 ring-1 ring-ring/30',
          bodyClassName,
          bodyProps?.className,
        )}
      >
        {children}
      </div>
      {footer ? <div data-slot="board-column-footer" className="tenon-column__footer border-t border-border/60 px-1.5 py-1.5">{footer}</div> : null}
    </section>
  )
}

/** The button at the foot of a column that adds to it: a quiet, full-width ghost button with a plus. Binder's. */
function ColumnAdd({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      data-slot="column-add"
      className={cn('h-8 w-full justify-start text-xs text-muted-foreground hover:text-foreground', className)}
      {...props}
    >
      <RiAddLine aria-hidden="true" className="size-3.5" />
      {children}
    </Button>
  )
}

/** What a column with nothing in it says. */
function BoardEmpty({ className, children, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="board-empty"
      className={cn(
        'tenon-column-empty pointer-events-none flex h-12 items-center justify-center rounded-sm border border-dashed border-border/60 text-xs text-muted-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { BoardColumn, ColumnAdd, BoardEmpty }
