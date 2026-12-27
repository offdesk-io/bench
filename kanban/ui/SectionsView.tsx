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
import { cn } from '@/lib/utils'
import { Stat } from '@tiagopedras/tenon-v1/react'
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
  /** The counted Tasks finished column, last in the row. null before a document
   *  is loaded: there is nothing to count yet. */
  reports: ReportsColumnsProps | null
  /** The four figures over the panels: what no panel counts. */
  figures: OverviewFigures
}

/* What the figures say, counted by overviewFigures() in 18-timeline.js over the
   open top-level tasks of the buckets on show. */
export interface OverviewFigures {
  late: number
  soon: number
  waiting: number
  doing: number
}

/* Overview is one sheet, as Binder's Overview is (pages/HomePage.tsx there):
   a row of figures, then one row of panels. In the OFFDESK theme the sheet is
   a single surface and its rows split it with hairlines, so nothing in it has
   a gap or an edge of its own (data-sheet, data-sheet-row and data-sheet-stack,
   theme/overview-looks.css). In light, dark and 1984 the same markup is
   Binder's separate panels with a gap between them.

   The figures come first, and each says something no panel under it does:
   what is late, what falls due in the next seven days, what waits on someone
   or on another task, and what is in Doing. They are plain, since Bench has no
   board filter for any of them to open.

   This week leads the first row, two tracks of four at desktop width, then
   Quick wins and Big rocks a track each: what to do now. Tasks finished has the
   row under it to itself, its three reports side by side: what got done.
   Narrower, This week takes the whole width and the two sit under it, and the
   reports stack; on a phone every panel is the width of the screen, one under
   another, in the same order. */

/* A reference section as a panel of the row: the same title and hint every
   one has always had, and the body, count and sort the section builder
   returned. */
function RefPanel(props: { title: string, desc: ReactNode, body: SectionBody, className?: string }) {
  const { title, desc, body, className } = props
  const sort = body.sort ?? (body.sortHTML ? <span dangerouslySetInnerHTML={{ __html: body.sortHTML }} /> : null)
  const filters = body.filters ?? (body.filtersHTML ? <span dangerouslySetInnerHTML={{ __html: body.filtersHTML }} /> : null)
  return (
    <SheetPanel
      title={title}
      desc={desc}
      count={body.count != null ? body.count : null}
      actions={(sort || filters) ? <>{sort}{filters}</> : null}
      className={cn('refcol prose', className)}
    >
      {body.body ?? <span dangerouslySetInnerHTML={{ __html: body.bodyHTML ?? '' }} />}
    </SheetPanel>
  )
}

export function OverviewView(props: OverviewViewProps) {
  const { bigRocks, thisWeek, quickWins, reports, figures } = props
  const weekEmpty = !thisWeek.count
  const quickEmpty = !quickWins.count
  const rocksEmpty = !bigRocks.count
  /* A panel with nothing in it gives up its track: the rest share the row, and a lone
     line says what is missing, so a row is never held open by a tall blank panel. */
  const shown = [!weekEmpty, !quickEmpty, !rocksEmpty].filter(Boolean).length
  const cols = shown === 3 ? 'md:grid-cols-3 xl:grid-cols-4' : shown === 2 ? 'md:grid-cols-2' : ''
  const span = shown === 3 ? 'md:col-span-3 xl:col-span-2' : undefined
  return (
    <>
      <div data-slot="overview" data-sheet="" data-sheet-stack="" className="ovsheet flex flex-col gap-4">
        <section data-sheet-row="" aria-label="Figures" className="ovstats grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat eyebrow="Late" value={figures.late} tone={figures.late ? 'error' : 'default'} caption="Past their due date" />
          <Stat eyebrow="Due in 7 days" value={figures.soon} caption="Today up to a week out" />
          <Stat eyebrow="Waiting" value={figures.waiting} caption="On someone or on another task" />
          <Stat eyebrow="Doing now" value={figures.doing} caption="In the Doing column" />
        </section>
        <div data-slot="sheet-row" data-sheet-row="" data-week={weekEmpty ? 'empty' : undefined} data-panels={shown}
             className={cn('ovrow tenon-board grid gap-3', cols)}>
          {shown === 0 ? (
            <p data-slot="week-note" className="weeknote m-0 px-4 py-2 text-xs text-muted-foreground">
              Nothing due this week, no quick wins and no big rocks.
            </p>
          ) : weekEmpty ? (
            <p data-slot="week-note" className={cn('weeknote m-0 px-4 py-2 text-xs text-muted-foreground', shown === 2 && 'md:col-span-2')}>
              Nothing due this week. Tag a task <code>week</code> to put it here.
            </p>
          ) : null}
          {weekEmpty ? null : (
            <RefPanel title="This week" desc={<>Everything tagged <code>week</code>, soonest first.</>} body={thisWeek} className={span} />
          )}
          {quickEmpty ? null : (
            <RefPanel title="Quick wins" desc={<>Yours to do: meeting agendas, <code>effort:S</code> and written messages.</>} body={quickWins} />
          )}
          {rocksEmpty ? null : (
            <RefPanel title="Big rocks" desc="High impact, L effort. Needs protected time." body={bigRocks} />
          )}
        </div>
        {reports ? (
          <div data-slot="sheet-row" data-sheet-row="" className="ovrow ovrow--finished tenon-board grid gap-3">
            <TasksFinishedPanel {...reports} />
          </div>
        ) : null}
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
