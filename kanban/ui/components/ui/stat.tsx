import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/* One figure with a small label above it and a caption below, in the
 * theme's Card look. `tone` colours the figure. */

const valueTone = cva('font-heading text-2xl font-semibold tabular-nums', {
  variants: {
    tone: {
      default: '',
      accent: 'text-accent-text',
      success: 'text-success-text',
      warning: 'text-warning-text',
      error: 'text-error-text',
    },
  },
  defaultVariants: { tone: 'default' },
})

function Stat({
  eyebrow,
  value,
  caption,
  tone,
  className,
  ...props
}: Omit<React.ComponentProps<'div'>, 'children'> & VariantProps<typeof valueTone> & { eyebrow?: React.ReactNode; value: React.ReactNode; caption?: React.ReactNode }) {
  return (
    <div data-slot="stat" className={cn('flex flex-col gap-1 rounded-2xl bg-card px-4 py-3 text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10', className)} {...props}>
      {eyebrow && <span className="text-sm text-muted-foreground">{eyebrow}</span>}
      <span className={valueTone({ tone })}>{value}</span>
      {caption && <span className="text-xs text-muted-foreground">{caption}</span>}
    </div>
  )
}

export { Stat }
