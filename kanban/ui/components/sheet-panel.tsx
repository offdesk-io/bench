import * as React from 'react'
import { cn } from '@/lib/utils'

/* A titled panel of Overview, Reports and Projects, drawn as Binder's Panel
 * (components/ui/panel.tsx, the panels of its Overview): a head with the
 * title, a count beside it and the panel's own controls at its end, a line
 * saying what the panel holds, then the body.
 *
 * Like the board's columns (board-column.tsx), it keeps Tenon's class names
 * on every part (`tenon-column`, `__head`, `__head-end`, `__title`, `__count`,
 * `__desc`, `__body`), because the suites and kanban/js find these panels by
 * them; with data-slot on the same element, Tenon 0's rules for them step
 * aside (vite.config.ts). Set inside a sheet (`data-sheet`), the OFFDESK
 * theme draws it with no edge of its own, so the panels beside it share one
 * hairline (theme/overview-looks.css). Nothing folds.
 */

interface SheetPanelProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  title: React.ReactNode
  titleAs?: React.ElementType
  /** How many things the panel holds. Null or an empty string draws none. */
  count?: React.ReactNode
  /** Before the count: a sort toggle, a filter, a picker. */
  actions?: React.ReactNode
  /** One line under the title saying what the panel is. */
  desc?: React.ReactNode
  bodyClassName?: string
}

function SheetPanel({
  title, titleAs: Title = 'h3', count, actions, desc, bodyClassName, className, children, ...props
}: SheetPanelProps) {
  const counted = count != null && count !== ''
  return (
    <section
      data-slot="panel"
      className={cn(
        'tenon-column flex min-w-0 flex-col overflow-hidden rounded-[min(var(--radius-4xl),24px)] bg-card text-sm text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10',
        className,
      )}
      {...props}
    >
      <div data-slot="panel-header" className="tenon-column__head flex flex-col gap-1 px-4 pt-3 pb-2">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <Title data-slot="panel-title" className="tenon-column__title m-0 min-w-0 font-heading text-base font-medium">
            {title}
          </Title>
          {(actions || counted) ? (
            <div data-slot="panel-action" className="tenon-column__head-end flex min-w-0 flex-wrap items-center justify-end gap-2">
              {actions}
              {counted ? (
                <span data-slot="panel-count" className="tenon-column__count inline-flex h-5 items-center bg-secondary px-2 text-xs font-medium text-secondary-foreground tabular-nums">
                  {count}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {desc ? <p data-slot="panel-description" className="tenon-column__desc m-0 text-xs text-muted-foreground">{desc}</p> : null}
      </div>
      <div data-slot="panel-content" className={cn('tenon-column__body flex min-w-0 flex-1 flex-col gap-2 px-4 pb-4', bodyClassName)}>
        {children}
      </div>
    </section>
  )
}

export { SheetPanel }
