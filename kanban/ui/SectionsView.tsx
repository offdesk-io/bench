/* Overview, Reports, Matrix and Timeline — the three views `renderSections()` in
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
import { BoardView, Column } from '@tiagopedras/tenon'
import type { BoardColumnConfig } from '@tiagopedras/tenon'
import {
  tasksFinishedColumn, writtenReportsColumn, type ReportsColumnsProps,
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
  bigRocks: SectionBody & { open: boolean }
  thisWeek: SectionBody & { open: boolean }
  quickWins: SectionBody & { open: boolean }
  /** The counted Tasks finished column, leading the row. null before a document
   *  is loaded: there is nothing to count yet. */
  reports: ReportsColumnsProps | null
}

/* Overview's row and the Reports page are one `BoardView` each, drawn locked
   and in `fill` layout: nothing on them is dragged, and the columns share the
   window's width by their `grow`, stop at their floors and scroll sideways
   under them, a column to a screen below 768px. The board is given no items,
   since every column brings its own body. */
const noItems: never[] = []
const noKey = () => ''
const noMove = () => false

/* A reference section as a column of the row: the same title and hint every
   one has always had, and the body, count, sort and open state the section
   builder returned. */
function refColumn(key: string, label: string, description: ReactNode, body: SectionBody & { open: boolean }): BoardColumnConfig {
  return {
    key,
    label,
    description,
    count: body.count != null ? body.count : null,
    sort: body.sort ?? (body.sortHTML ? <span dangerouslySetInnerHTML={{ __html: body.sortHTML }} /> : null),
    filters: body.filters ?? (body.filtersHTML ? <span dangerouslySetInnerHTML={{ __html: body.filtersHTML }} /> : null),
    className: 'refcol prose',
    collapsible: true,
    collapseKey: 'ov:' + label,
    open: body.open,
    body: body.body ?? <span dangerouslySetInnerHTML={{ __html: body.bodyHTML ?? '' }} />,
  }
}

function FillRow({ columns }: { columns: BoardColumnConfig[] }) {
  return (
    <BoardView
      layout="fill"
      locked
      columnTitleAs="h3"
      columns={columns}
      items={noItems}
      getKey={noKey}
      getColumn={noKey}
      onMove={noMove}
    />
  )
}

export function OverviewView(props: OverviewViewProps) {
  const { bigRocks, thisWeek, quickWins, reports } = props
  /* What got done is the thing to read before picking up anything else, so it
     leads, and the row runs backwards through the week from there. */
  const columns: BoardColumnConfig[] = []
  if (reports) columns.push(tasksFinishedColumn(reports))
  columns.push(
    refColumn('big-rocks', 'Big rocks', 'High impact, L effort. Needs protected time.', bigRocks),
    refColumn('this-week', 'This week', <>Everything tagged <code>week</code>, soonest first.</>, thisWeek),
    refColumn('quick-wins', 'Quick wins', <>Yours to do: meeting agendas, <code>effort:S</code> and written messages.</>, quickWins),
  )
  return (
    <>
      <FillRow columns={columns} />
      <ListNote />
    </>
  )
}

/* ---- Reports ---- */

export interface ReportsViewProps {
  /** null before a document is loaded: there is nothing to count yet. */
  reports: ReportsColumnsProps | null
}

/* Written reports alone: a reading width and no more, 420px to 600px. */
export function ReportsView({ reports }: ReportsViewProps) {
  if (!reports) return null
  return <FillRow columns={[{ ...writtenReportsColumn(reports), minWidth: '420px' }]} />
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
