/* FloatingAssistantButton: the one button that opens an app's assistant, fixed
 * at the bottom right of the screen.
 *
 * Written to be lifted into Tenon: it imports only the package's Button and
 * React, names no id, class or file of the app it sits in, and carries its own
 * placement. Moving it is a copy of this file and its test.
 *
 * What an app must supply:
 *   label      the words on the button ("Ask Julia")
 *   onClick    what a press does (open the chat, a prompt, a panel)
 *   open       whether what it opens is open now, for aria-expanded and
 *              data-state. Default false.
 * and, only when the defaults do not fit:
 *   icon       a node drawn before the label
 *   ariaLabel  when the spoken name should differ from the label
 *   offset     { bottom, right, inset }: pixels or any CSS length. `bottom` and
 *              `right` are the gap to the screen's edges (16px). `inset` is
 *              extra bottom room for something fixed along the bottom edge, such
 *              as a phone's tab bar (0). The device's safe area (the home bar,
 *              a notch) is added to the bottom and the right on top of these.
 *   zIndex     where it sits among the app's fixed layers. The default is under
 *              menus, drawers and dialogs, so none of them is ever covered.
 * Any other prop (id, title, data-*) goes on the button.
 *
 * Placement is set as CSS variables on the button (--assistant-fab-bottom,
 * --assistant-fab-right, --assistant-fab-inset, --assistant-fab-z), so a
 * stylesheet can also set them on :root, for instance for a narrow screen.
 * The app keeps its content clear of the button's corner: it is fixed, so it
 * covers whatever is under it, and the last card of a column needs room below.
 */
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { Button } from '@tiagopedras/tenon-v1/react'

type Length = number | string

export interface FloatingAssistantButtonProps extends Omit<ComponentProps<typeof Button>, 'children' | 'onClick' | 'style'> {
  label: string
  onClick: () => void
  open?: boolean
  icon?: ReactNode
  ariaLabel?: string
  offset?: { bottom?: Length, right?: Length, inset?: Length }
  zIndex?: number
}

const px = (v: Length) => (typeof v === 'number' ? v + 'px' : v)

export function FloatingAssistantButton({
  label, onClick, open = false, icon, ariaLabel, offset, zIndex, className, ...rest
}: FloatingAssistantButtonProps) {
  const vars: Record<string, string> = {}
  if (offset?.bottom !== undefined) vars['--assistant-fab-bottom'] = px(offset.bottom)
  if (offset?.right !== undefined) vars['--assistant-fab-right'] = px(offset.right)
  if (offset?.inset !== undefined) vars['--assistant-fab-inset'] = px(offset.inset)
  if (zIndex !== undefined) vars['--assistant-fab-z'] = String(zIndex)
  const style = {
    position: 'fixed',
    right: 'calc(var(--assistant-fab-right, 16px) + env(safe-area-inset-right, 0px))',
    bottom: 'calc(var(--assistant-fab-bottom, 16px) + var(--assistant-fab-inset, 0px) + env(safe-area-inset-bottom, 0px))',
    zIndex: 'var(--assistant-fab-z, 24)',
    ...vars,
  } as CSSProperties
  return (
    <Button
      type="button"
      variant="outline"
      data-slot="assistant-fab"
      data-state={open ? 'open' : 'closed'}
      aria-expanded={open}
      aria-label={ariaLabel}
      className={['h-9 gap-2 rounded-full bg-popover px-4 text-sm font-medium text-popover-foreground shadow-lg hover:bg-muted dark:bg-popover dark:hover:bg-muted', className].filter(Boolean).join(' ')}
      style={style}
      onClick={onClick}
      {...rest}
    >
      {icon}
      <span>{label}</span>
    </Button>
  )
}
