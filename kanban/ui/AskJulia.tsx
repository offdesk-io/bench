/* Bench's way into Julia: the shared floating assistant button, with Bench's
 * words and icon. What a press does (open the prompt on the whole list) and
 * whether it is open come from 10a-focus-prompt.js. The id is what the suites
 * and the focus code look for. */
import { FloatingAssistantButton } from '@/components/FloatingAssistantButton'

function Hexagon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5l5.6 3.25v6.5L8 14.5l-5.6-3.25v-6.5z" fill="#6aa0ff" />
    </svg>
  )
}

export function AskJulia({ open, onOpen }: { open: boolean, onOpen: () => void }) {
  return (
    <FloatingAssistantButton
      id="askJulia"
      label="Ask Julia"
      title="Ask Julia about the whole list"
      icon={<Hexagon />}
      open={open}
      onClick={onOpen}
    />
  )
}
