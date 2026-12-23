/* Overview, Reports, Matrix and Timeline — the views `renderSections()` in
 * `kanban/js/18-timeline.js` composes, as components. `refSection()`'s job —
 * wrapping a section in the same `Column` every board column already is —
 * moves here; `$('#lists').innerHTML = '<div class="lists ...">' + html +
 * '</div>' + the trailing note` does too.
 *
 * The shell only. Each section's body is its own component, built from data
 * the section builders in kanban/js/ return: `RefSection` and `ContextBody`
 * for Overview, `MatrixBody` and `ChainBody` for the Matrix, and
 * `TimelineBody` for the Timeline, whose drags are props on it. What still
 * arrives as `{ __html }` goes through `SectionBody.bodyHTML` below.
 *
 * What *is* real here: every title and hint is written once, in this file,
 * rather than concatenated in `refSection()`'s caller — the six of them never
 * vary, so there was no prop to be made of them. A `` `week` `` in a hint is a
 * real `<code>` now rather than something `mdInline()` had to be asked to
 * make one.
 */
import type { ReactNode } from 'react'
import { Column } from '@tiagopedras/tenon'
import { Stat } from '@/components/ui/stat'
import { SheetPanel } from '@/components/sheet-panel'
import {
  TasksFinishedPanel, WrittenReportsPanel, type ReportsColumnsProps,
} from './ReportsColumns'

/* A body a section builder already rendered — `{ html, n, filters, sort }`
   from `matrixSection()`, or a plainer version of the same shape from the
   Overview and Timeline builders. */
export interface SectionBody {
  /** The body as markup a builder rendered, or as nodes. A section is one or
   *  the other; the Matrix has moved to nodes and the rest have not. */
  bodyHTML?: string
  body?: ReactNode
  count?: number | null
  sortHTML?: string
  sort?: ReactNode
  filtersHTML?: string
  filters?: ReactNode
}

/* One column, built the way every one of the eight below is: a hardcoded
   title and hint, a body a section builder already rendered, and whether it
   is open — Overview's own five remember that per section, Matrix's two and
   the Timeline's one are always open (see refSection() in 18-timeline.js,
   before this port, for why). */
function Section(props: {
  title: string
  hint: ReactNode
  body: SectionBody
  collapsible?: boolean
  collapseKey?: string
  open?: boolean
}) {
  const { title, hint, body, collapsible, collapseKey, open } = props
  return (
    <Column
      titleAs="h3"
      title={title}
      desc={hint}
      count={body.count != null ? body.count : null}
      sort={body.sort ?? (body.sortHTML ? <span dangerouslySetInnerHTML={{ __html: body.sortHTML }} /> : null)}
      filters={body.filters ?? (body.filtersHTML ? <span dangerouslySetInnerHTML={{ __html: body.filtersHTML }} /> : null)}
      className="refcol prose"
      collapsible={collapsible}
      collapseKey={collapseKey}
      open={open}
      children={body.body ?? <span dangerouslySetInnerHTML={{ __html: body.bodyHTML ?? '' }} />}
    />
  )
}

/* Below the grid on every one of these three views — generated from the
   tags on the tasks, never hand-kept, so it is the same line regardless of
   which of the three is showing. */
function ListNote() {
  return (
    <p className="help listnote">
      Generated from the tags on the tasks, so every card here is a real task. Open one to change
      it, then Save.
    </p>
  )
}

/* ---- Overview ---- */

export interface OverviewViewProps {
  bigRocks: SectionBody
  thisWeek: SectionBody
  quickWins: SectionBody
  /** The counted Tasks finished column, leading the row. null before a document
   *  is loaded: there is nothing to count yet. */
  reports: ReportsColumnsProps | null
}

/* Overview is one sheet, as Binder's Overview is (pages/HomePage.tsx there):
   a row of figures, then one row of panels. In the OFFDESK theme the sheet is
   a single surface and its rows split it with hairlines, so nothing in it has
   a gap or an edge of its own (data-sheet, data-sheet-row and data-sheet-stack,
   theme/overview-looks.css). In light, dark and 1984 the same markup is
   Binder's separate panels with a gap between them.

   The figures come first: how much got done in the window, then how many cards
   each reference panel holds, in the order of the panels under them. The
   Completed figure that headed Tasks finished is the first of them.

   Tasks finished leads the row of panels, two tracks of five at desktop width,
   with the three reference panels a track each. What got done is the thing to
   read before picking up anything else, so it leads, and the row runs
   backwards through the week from there. Narrower, it takes the whole width
   and the three sit under it; on a phone every panel is the width of the
   screen, one under another. */

/* A reference section as a panel of the row: the same title and hint every
   one has always had, and the body, count and sort the section builder
   returned. */
function RefPanel(props: { title: string, desc: ReactNode, body: SectionBody }) {
  const { title, desc, body } = props
  const sort = body.sort ?? (body.sortHTML ? <span dangerouslySetInnerHTML={{ __html: body.sortHTML }} /> : null)
  const filters = body.filters ?? (body.filtersHTML ? <span dangerouslySetInnerHTML={{ __html: body.filtersHTML }} /> : null)
  return (
    <SheetPanel
      title={title}
      desc={desc}
      count={body.count != null ? body.count : null}
      actions={(sort || filters) ? <>{sort}{filters}</> : null}
      className="refcol prose"
    >
      {body.body ?? <span dangerouslySetInnerHTML={{ __html: body.bodyHTML ?? '' }} />}
    </SheetPanel>
  )
}

export function OverviewView(props: OverviewViewProps) {
  const { bigRocks, thisWeek, quickWins, reports } = props
  const n = (b: SectionBody) => (b.count != null ? b.count : 0)
  return (
    <>
      <div data-slot="overview" data-sheet="" data-sheet-stack="" className="ovsheet flex flex-col gap-4">
        <section data-sheet-row="" aria-label="Figures" className="ovstats grid grid-cols-2 gap-3 md:grid-cols-4">
          {reports ? <Stat eyebrow="Tasks finished" value={reports.completed.total} caption={reports.completed.totalLine} /> : null}
          <Stat eyebrow="Big rocks" value={n(bigRocks)} caption="High impact, L effort" />
          <Stat eyebrow="This week" value={n(thisWeek)} caption={<>Tagged <code>week</code></>} />
          <Stat eyebrow="Quick wins" value={n(quickWins)} caption="Yours, small or written" />
        </section>
        <div data-slot="sheet-row" data-sheet-row="" className="ovrow tenon-board grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {reports ? <TasksFinishedPanel {...reports} className="md:col-span-3 xl:col-span-2" /> : null}
          <RefPanel title="Big rocks" desc="High impact, L effort. Needs protected time." body={bigRocks} />
          <RefPanel title="This week" desc={<>Everything tagged <code>week</code>, soonest first.</>} body={thisWeek} />
          <RefPanel title="Quick wins" desc={<>Yours to do: meeting agendas, <code>effort:S</code> and written messages.</>} body={quickWins} />
        </div>
      </div>
      <ListNote />
    </>
  )
}

/* ---- Reports ---- */

export interface ReportsViewProps {
  /** null before a document is loaded: there is nothing to count yet. */
  reports: ReportsColumnsProps | null
}

/* Written reports alone, one panel at a reading width. */
export function ReportsView({ reports }: ReportsViewProps) {
  if (!reports) return null
  return (
    <div data-slot="reports" data-sheet="" className="rvsheet max-w-[600px]">
      <WrittenReportsPanel {...reports} />
    </div>
  )
}

/* ---- Matrix ---- */

export interface MatrixViewProps {
  impactEffort: SectionBody
  dependencyChain: SectionBody
}

export function MatrixView({ impactEffort, dependencyChain }: MatrixViewProps) {
  return (
    <>
      <div className="lists mview">
        <Section title="Impact against effort"
          hint={<>Every open task by its two scores, except the ones parked in Backlog. One dot per
            task, coloured by bucket — <span className="hoverword">hover</span>
            <span className="tapword">tap</span> for the title, then open it from the card. Faded
            dots are waiting on a review or on another task.</>}
          body={impactEffort} />
        <Section title="Dependency chain" hint={<>Built from every <code>blocked-by:</code> tag.</>}
          body={dependencyChain} />
      </div>
      <ListNote />
    </>
  )
}

/* ---- Timeline ---- */

export interface TimelineViewProps {
  timeline: SectionBody
}

export function TimelineView({ timeline }: TimelineViewProps) {
  return (
    <>
      <div className="lists tview">
        <Section title="Timeline"
          hint={<>Open top-level tasks as bars and milestones across their <code>start:</code>/
            <code>due:</code> dates, one lane per bucket. A <code>due:</code> with no{' '}
            <code>start:</code> draws as a diamond rather than a guessed bar. An undated task has an
            empty row — click it to give it a due date.</>}
          body={timeline} />
      </div>
      <ListNote />
    </>
  )
}
