/* The task drawer's frame, drawn by React: the head's left half and the two
 * columns of the body.
 *
 * openDrawer() (kanban/js/19-drawer.js) used to join the whole panel into one
 * HTML string and assign it to #dbody, then reach into it by id. The structure
 * is JSX now, with the same ids, classNames and nesting, so board.css and the
 * 31 places that query #drawer or #dbody read what they always read.
 *
 * What stays a string is the interior of the pieces that already had a
 * renderer of their own (the step sliders, the Delegate and Theme selects, the
 * tag chips, the agenda and suggestion lists). They arrive as HTML and are
 * inserted into the element React drew for them, with no wrapper node, because
 * rules such as `.field > span` and `.dcol > details` match direct children.
 * React never renders children into those elements, so what the classic
 * scripts write into them later (the History and Files boxes, the Description
 * rendering) is not overwritten.
 *
 * The caller mounts a body with a new `key` every time, so React replaces the
 * old panel rather than patching it, as assigning innerHTML always did.
 */
import { useLayoutEffect, useRef } from 'react'
import { RiArrowRightSLine } from '@remixicon/react'
import { ToggleChip } from '@tiagopedras/tenon'
import { cn } from '@/lib/utils'

/* HTML placed inside an element React has drawn empty. `where` follows
   insertAdjacentHTML: the summary of a <details> comes first, so the body goes
   at its end; a column's extra sections go at its start. */
function useHTML(html: string | undefined, where: InsertPosition = 'beforeend') {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (html && ref.current) ref.current.insertAdjacentHTML(where, html)
  }, [])
  return ref as React.RefObject<any>
}

export interface DrawerHeadLeadProps {
  title: string
  help: string
  /** The headline pin. Null hides it, as a project panel does. */
  headline: { on: boolean; label: string; hint: string; disabled: boolean; onClick?: () => void } | null
  /** Open project folder. Null hides it. */
  folder: { onClick: () => void } | null
}

export function DrawerHeadLead(p: DrawerHeadLeadProps) {
  return (
    <>
      <strong id="drawerTitle" data-slot="sheet-title">{p.title}</strong>
      <span className="help" id="dheadHelp" title={p.help}>{p.help}</span>
      <span className="spacer" />
      <button
        type="button" id="dheadHl"
        className={'btn small hlpin' + (p.headline ? (p.headline.on ? ' on' : '') : ' hidden')}
        title={p.headline ? p.headline.hint : undefined}
        disabled={p.headline ? p.headline.disabled : false}
        onClick={p.headline ? p.headline.onClick : undefined}
      >{p.headline ? p.headline.label : 'Make headline'}</button>
      <button
        type="button" id="dheadProj"
        className={'btn small hlpin' + (p.folder ? '' : ' hidden')}
        onClick={p.folder ? p.folder.onClick : undefined}
      >Open project folder</button>
    </>
  )
}

/* An element whose whole interior is HTML from a string renderer. */
function HTMLBox({ as: Tag = 'div', html, ...rest }: { as?: any; html: string; [k: string]: any }) {
  return <Tag {...rest} dangerouslySetInnerHTML={{ __html: html }} />
}

/* The class lists Binder's SheetSection gives a section, written out in
   full; sideSection() in kanban/js/19-drawer.js writes the same ones into its
   strings. A subsection is the same head with a field label for its title and
   no rule above it. */
const SECTION = 'field sugg group/section block min-w-0 [[data-slot=sheet-section]+&]:border-t [[data-slot=sheet-section]+&]:border-t-border [[data-slot=sheet-section]+&]:pt-6'
const SUBSECTION = 'field sugg subsec group/subsection block min-w-0'
const HEAD = 'flex min-w-0 items-center gap-1 text-foreground'
const SUMMARY = HEAD + " cursor-pointer list-none rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-details-marker]:hidden [&::marker]:content-['']"

function SectionHead({ label, sub, still }: { label: string; sub?: boolean; still?: boolean }) {
  return (
    <>
      <RiArrowRightSLine
        aria-hidden="true"
        className={cn(
          'flex-none text-muted-foreground transition-transform duration-120 ease-[ease] motion-reduce:transition-none',
          sub ? 'size-3.5 group-open/subsection:rotate-90' : 'size-4 group-open/section:rotate-90',
          still && 'invisible',
        )}
      />
      {sub
        ? <span data-slot="sheet-subsection-title" className="min-w-0 text-xs leading-normal text-muted-foreground">{label}</span>
        : <h3 data-slot="sheet-section-title" className="m-0 min-w-0 font-heading text-sm leading-normal font-semibold text-inherit">{label}</h3>}
    </>
  )
}

/* A heading that does not fold, its title lined up with the ones that do:
   Title. */
function PlainSection({ label, className, children }: { label: string; className?: string; children?: React.ReactNode }) {
  return (
    <div data-slot="sheet-section" className={cn(SECTION, className)}>
      <div data-slot="sheet-section-head" className={HEAD}><SectionHead label={label} still /></div>
      {children}
    </div>
  )
}

/* One collapsible section, the structure sideSection() builds as a string.
   The body is HTML (children are for the few that are plain), and `sub`
   marks a subsection. */
function SideSection(p: {
  label: string; id: string; count?: number; sub?: boolean
  /** A subsection holding only its empty state: no fold, no caret, always shown. */
  empty?: boolean
  /** Overrides the 'sugg:<id>' collapse key, for a section whose stored state predates it. */
  collapseKey?: string
  /** Extra class on the <details>. */
  className?: string
  open: (key: string) => boolean; html?: string
  /** Buttons in the title bar, on the right (sideSection()'s `action`). */
  action?: React.ReactNode
  children?: React.ReactNode
}) {
  const key = p.collapseKey || 'sugg:' + p.id
  const ref = useHTML(p.html)
  if (p.sub && p.empty) {
    return (
      <div data-slot="sheet-subsection" className={cn(SUBSECTION, 'nocollapse')} data-collapse={key}>
        <div data-slot="sheet-section-head" className={HEAD}><SectionHead label={p.label} sub still /></div>
        {p.children}
      </div>
    )
  }
  return (
    <details
      ref={ref} data-slot={p.sub ? 'sheet-subsection' : 'sheet-section'} className={cn(p.sub ? SUBSECTION : SECTION, p.className)}
      data-collapse={key} open={p.open(key)}
    >
      <summary data-slot="sheet-section-head" className={SUMMARY}>
        <SectionHead label={p.label} sub={p.sub} />
        {p.count && p.count > 1 ? <em className="sublabel ml-1.5 flex-none text-xs not-italic text-muted-foreground tabular-nums">{p.count}</em> : null}
        {p.action ? <span data-slot="sheet-section-action" className="sumaction ml-auto flex flex-none items-center gap-2 whitespace-nowrap">{p.action}</span> : null}
      </summary>
      {p.children}
    </details>
  )
}

export interface DrawerBodyProps {
  ro: boolean
  title: string
  /** Inner HTML of the Theme field, or null when the bucket has no themes. */
  themeHTML: string | null
  /** Inner HTML of the Lead field, or empty when there is nothing to show. */
  leadHTML: string
  /** Whether a section is open, by its data-collapse key. */
  open: (key: string) => boolean
  /** Inner HTML of the Column, Impact, Effort and Delegate fields. */
  columnHTML: string
  impactHTML: string
  effortHTML: string
  delegateHTML: string
  repeat: { label: string; next: string; loose: boolean } | null
  /** Start after due. */
  dateWarn: boolean
  /** "Hidden from Quick wins until …", or empty. */
  dateNote: string
  urgent: boolean
  /** Inner HTML of the Tags field. */
  tagsHTML: string
  subCount: number
  canCompleteAll: boolean
  /** The Outputs subsections, as HTML. */
  outputsHTML: string
  /** Chats and Dependencies, as HTML; empty while DRAWER_HIDDEN has them off. */
  extraSideHTML: string
  historyHTML: string
  /** A task just made with + Add task: Bucket, Due and Delegate to sit under
   *  the title instead of inside the closed Details section. */
  fresh?: boolean
  /** The bucket as chips, one picked, for a new task made under the All tab.
   *  Null keeps the Bucket dropdown. */
  bucketChips?: { name: string; picked: boolean }[] | null
  onBucketChip?: (name: string) => void
}

export function DrawerBody(p: DrawerBodyProps) {
  const { ro } = p
  const side = useHTML(p.extraSideHTML, 'afterbegin')
  const noteOpen = p.open('notes')
  const bucketField = p.bucketChips ? (
    <div className="field">
      <span>Bucket</span>
      <div className="bucketchips" id="f-bucket-chips">
        {p.bucketChips.map(c => (
          <ToggleChip
            key={c.name} pressed={c.picked} disabled={ro}
            onClick={() => p.onBucketChip && p.onBucketChip(c.name)}
          >{c.name}</ToggleChip>
        ))}
      </div>
    </div>
  ) : <div className="field"><span>Bucket</span><div data-pick-host="f-bucket" /></div>
  const delegateField = <HTMLBox className="field" html={'<span>Delegate to</span>' + p.delegateHTML} />
  return (
    <div className="dcols">
      <div className="dcol dcol-main">
        <PlainSection label="Title" className="heading">
          <input type="text" id="f-title" defaultValue={p.title} disabled={ro} />
        </PlainSection>
        {p.fresh ? (
          <div className="dnewfields">
            {bucketField}
            <div id="f-dates" />
            {delegateField}
          </div>
        ) : null}
        <SideSection label="Details" id="details" collapseKey="details" className="dgroup" open={p.open}>
          {p.fresh ? null : bucketField}
          {p.themeHTML != null ? <HTMLBox className="field" html={'<span>Theme</span>' + p.themeHTML} /> : null}
          <details data-slot="sheet-subsection" className={SUBSECTION} data-collapse="notes" open={noteOpen}>
            <summary data-slot="sheet-section-head" className={SUMMARY}><SectionHead label="Description" sub /></summary>
            <div id="f-body-view" className="repdoc noteview" title={ro ? undefined : 'Click to edit'} />
            <div id="f-body-mount" />
          </details>
          <HTMLBox className="field" html={'<span>Column</span>' + p.columnHTML} />
          <div className="grid2">
            <HTMLBox className="field" html={'<span>Impact</span>' + p.impactHTML} />
            <HTMLBox className="field" html={'<span>Effort</span>' + p.effortHTML} />
          </div>
          {p.fresh ? null : delegateField}
          {p.leadHTML ? <HTMLBox className="field" html={'<span>Lead</span>' + p.leadHTML} /> : null}
          {p.fresh ? null : <div id="f-dates" />}
          {p.repeat ? (
            <>
              <div className="field">
                <span>Repeats</span>
                <span className="dpbtn" style={{ cursor: 'default' }}>{p.repeat.label}</span>
              </div>
              <span className="help">Next: {p.repeat.next}</span>
              {p.repeat.loose ? <span className="help">Usual shape, not a fixed rule — the date moves around it.</span> : null}
            </>
          ) : null}
          {p.dateWarn ? <p className="datewarn">This cannot start until after it is due. One of the two dates is wrong.</p> : null}
          {p.dateNote ? <p className="datenote">{p.dateNote}</p> : null}
          <div className="field">
            <span>Flags</span>
            <label className="toggle">
              <input type="checkbox" id="f-urgent" defaultChecked={p.urgent} disabled={ro} /> urgent
            </label>
          </div>
          <HTMLBox className="field" html={p.tagsHTML} />
        </SideSection>
        <SideSection
          label="Subtasks" id="subtasks" count={p.subCount} open={p.open}
          action={ro && !p.canCompleteAll ? undefined : (
            <>
              {p.canCompleteAll ? <button type="button" className="btn outline small" id="f-completeall">Complete all</button> : null}
              {ro ? null : <button type="button" className="btn outline small" id="f-addsub" title="Enter keeps adding, blank Enter stops">Add sub-task…</button>}
            </>
          )}
        >
          <div id="f-subs-host" />
        </SideSection>
      </div>
      <div className="dcol dcol-side" ref={side}>
        <SideSection label="Outputs" id="outputs" open={p.open} html={p.outputsHTML} />
        <SideSection label="History" id="history" open={p.open} html={p.historyHTML} />
      </div>
    </div>
  )
}
