/* The one modal every sheet on the board opens in, drawn with Tenon's Modal.
 *
 * showModal() in kanban/js/23-conflict-modal.js is the only caller. It keeps
 * the orchestration: which modal is open, what closing it runs, and the
 * callers that query the body straight after opening it. So the body and the
 * subtitle arrive as HTML strings, the way every caller has always built them,
 * and mountBoardModal() commits before it returns so those queries find the
 * nodes. It hands back the box (`[data-slot="dialog-content"].boardmodal`), which
 * is what `modalEl` points at.
 */
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from '@tiagopedras/tenon-v1/react'
import { cn } from '@/lib/utils'

export interface BoardModalButton {
  label: string
  primary?: boolean
  danger?: boolean
  agree?: boolean
  reject?: boolean
}

export interface BoardModalProps {
  heading: string
  /** HTML, as callers have always passed it. Empty draws no subtitle. */
  subHTML: string
  bodyHTML: string
  buttons: BoardModalButton[]
  /** The document-width variant (760px) rather than the confirmation size. */
  wide?: boolean
  /** One more class on the box, for a body shape of its own. `planmodal`
      with `wide` is the 912px resizable plan reader. */
  cls?: string
  /** Cannot be dismissed: no X, and the scrim and Escape do nothing. Only a
      button closes it. First-run setup is the one caller. */
  required?: boolean
  /** A button was pressed, by index. The caller closes and runs it. */
  onPick: (i: number) => void
  /** The X, the scrim or Escape. */
  onClose: () => void
}

function variantOf(b: BoardModalButton): 'default' | 'destructive' | 'outline' {
  if (b.primary || b.agree) return 'default'
  if (b.reject || b.danger) return 'destructive'
  return 'outline'
}

export function BoardModal(p: BoardModalProps) {
  const plan = !!(p.wide && p.cls && p.cls.split(/\s+/).includes('planmodal'))
  const primary = p.buttons.findIndex(b => b.primary)
  return (
    <Modal open onOpenChange={o => { if (!o && !p.required) p.onClose() }}>
      <ModalContent
        size={plan ? 'xl' : p.wide ? 'lg' : 'md'}
        initialFocus="footer"
        className={cn('boardmodal', plan && 'boardmodal--resizable', p.cls)}
        style={plan ? { width: 'min(912px, calc(100% - 2rem))' } : undefined}
        onSubmitKey={primary > -1 ? () => p.onPick(primary) : undefined}
      >
        <ModalHeader
          title={p.heading}
          closeButton={!p.required}
          subtitle={p.subHTML ? <span dangerouslySetInnerHTML={{ __html: p.subHTML }} /> : undefined}
        />
        <ModalBody><div className="mid" dangerouslySetInnerHTML={{ __html: p.bodyHTML }} /></ModalBody>
        <ModalFooter>
          {p.buttons.map((b, i) => (
            <Button key={i} variant={variantOf(b)} data-i={i} onClick={() => p.onPick(i)}>{b.label}</Button>
          ))}
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

/* The host is a node showModal() created and appends to body; the Modal
   itself portals to body beside it. One root per host, dropped on unmount. */
const modalRoots = new WeakMap<Element, Root>()

export function mountBoardModal(host: Element, props: BoardModalProps): HTMLElement | null {
  let root = modalRoots.get(host)
  if (!root) { root = createRoot(host); modalRoots.set(host, root) }
  const r = root
  flushSync(() => { r.render(<BoardModal {...props} />) })
  const boxes = document.querySelectorAll('[data-slot="dialog-content"].boardmodal')
  return (boxes[boxes.length - 1] as HTMLElement | undefined) ?? null
}

export function unmountBoardModal(host: Element): void {
  const root = modalRoots.get(host)
  if (!root) return
  root.unmount()
  modalRoots.delete(host)
}
