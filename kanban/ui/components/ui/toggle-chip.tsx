import * as React from 'react'
import { cn } from '@/lib/utils'

/* A small filter button that is either applied or not, drawn as the theme's
 * outline Toggle. `pressed` sets aria-pressed; a pressed chip is filled. */

function ToggleChip({
  pressed,
  className,
  type = 'button',
  ...props
}: Omit<React.ComponentProps<'button'>, 'aria-pressed'> & {
  /** Whether the filter it stands for is applied. */
  pressed: boolean
}) {
  return (
    <button
      data-slot="toggle-chip"
      type={type}
      aria-pressed={pressed}
      className={cn(
        'inline-flex h-7 cursor-pointer items-center rounded-2xl border border-border bg-background px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 dark:bg-transparent',
        pressed && 'border-transparent bg-secondary text-foreground hover:bg-secondary',
        className,
      )}
      {...props}
    />
  )
}

export { ToggleChip }
