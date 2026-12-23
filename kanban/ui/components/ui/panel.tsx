import * as React from 'react'
import { cn } from '@/lib/utils'

/* A titled panel in the theme's Card look: a head with the title, a count
 * beside it and actions at its end, over a body that spaces its children.
 * A section, so its title can be a heading of the page. */

function Panel({ className, ...props }: React.ComponentProps<'section'>) {
  return (
    <section
      data-slot="panel"
      className={cn(
        'flex min-h-30 flex-col overflow-hidden rounded-[min(var(--radius-4xl),24px)] bg-card text-sm text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10',
        className,
      )}
      {...props}
    />
  )
}

function PanelHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="panel-header"
      className={cn('flex min-h-12 items-center justify-between gap-2 px-4 pt-3 pb-2', className)}
      {...props}
    />
  )
}

type PanelTitleProps = React.HTMLAttributes<HTMLElement> & {
  /** The title's element: h2 for a section of the page, h3 for one inside a view. */
  as?: React.ElementType
}

function PanelTitle({ as: Title = 'h2', className, ...props }: PanelTitleProps) {
  return <Title data-slot="panel-title" className={cn('m-0 min-w-0 font-heading text-base font-medium', className)} {...props} />
}

function PanelAction({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="panel-action" className={cn('flex min-w-0 flex-wrap items-center justify-end gap-2', className)} {...props} />
}

function PanelContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="panel-content" className={cn('flex min-w-0 flex-1 flex-col gap-2 px-4 pb-4', className)} {...props} />
}

/** The preview's secondary badge beside the title: how many things the panel holds. */
function PanelCount({ className, ...props }: React.ComponentProps<'span'>) {
  return <span data-slot="panel-count" className={cn('ml-1.5 inline-flex h-5 items-center bg-secondary px-2 text-xs font-medium text-secondary-foreground tabular-nums', className)} {...props} />
}

export { Panel, PanelHeader, PanelTitle, PanelAction, PanelContent, PanelCount }
