import * as React from 'react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

/* The theme's Badge in one of Binder's tones: a status colour, or one of the
 * ten chart colours as text on the neutral chip. `urgent` and `soon` are the
 * due-date tones. The status and chart colours are Tenon's variables (lib/colour.ts says what
 * each one means). */

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'info' | 'running' | 'urgent' | 'soon'
export type BadgeChart = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
export type ToneBadgeVariant = BadgeTone | `chart-${BadgeChart}`

const TONE: Record<ToneBadgeVariant, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  accent: 'bg-selected text-accent-text',
  success: 'bg-success-subtle text-success-text',
  warning: 'bg-warning-subtle text-warning-text',
  error: 'bg-error-subtle text-error-text',
  info: 'bg-info-subtle text-info-text',
  running: 'bg-running-subtle text-running-text',
  urgent: 'bg-secondary text-status-over',
  soon: 'bg-secondary text-status-soon',
  'chart-1': 'bg-secondary text-[var(--tag-1)]',
  'chart-2': 'bg-secondary text-[var(--tag-2)]',
  'chart-3': 'bg-secondary text-[var(--tag-3)]',
  'chart-4': 'bg-secondary text-[var(--tag-4)]',
  'chart-5': 'bg-secondary text-[var(--tag-5)]',
  'chart-6': 'bg-secondary text-[var(--tag-6)]',
  'chart-7': 'bg-secondary text-[var(--tag-7)]',
  'chart-8': 'bg-secondary text-[var(--tag-8)]',
  'chart-9': 'bg-secondary text-[var(--tag-9)]',
  'chart-10': 'bg-secondary text-[var(--tag-10)]',
}

/** The variant for a tone or a chart colour. A chart colour wins. */
function badgeVariant(tone?: BadgeTone, chart?: BadgeChart): ToneBadgeVariant {
  return chart ? (`chart-${chart}` as const) : (tone ?? 'neutral')
}

function ToneBadge({
  className,
  variant,
  dot,
  children,
  ...props
}: React.ComponentProps<'span'> & { variant?: ToneBadgeVariant | null; dot?: boolean }) {
  const tone = variant ?? 'neutral'
  return (
    <Badge variant="secondary" data-variant={tone} className={cn(TONE[tone], className)} {...props}>
      {dot && <span aria-hidden="true" className="size-1.5 flex-none rounded-full bg-current" />}
      {children}
    </Badge>
  )
}

export { ToneBadge, badgeVariant }
