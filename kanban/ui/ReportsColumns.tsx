/* Reports — the counted half and the written half, as two columns on two pages.
 *
 * They were a tab of their own until 19 Sep 2026, then the ends of Overview's
 * row, and are split now: Tasks finished leads Overview's row (`OverviewView`
 * in SectionsView.tsx), at twice a reference column's width, and Written
 * reports is the Reports tab on its own (`ReportsView`).
 *
 * Neither folds. They did from the tab's end until 29 Nov 2026, along with
 * every other column on Overview, and the fold memory went with it.
 *
 * Both heads are the column head every other column on the row carries, using
 * the same slots for the same things. The count is how many tasks the window
 * holds, and how many reports are in the folder. The description says what the
 * column is, in one line. The window picker governs every report in the counted
 * column — the counts and the pace chart alike — so it is a
 * column filter and sits in that head's Filters slot beside Plans' dropdown and
 * Matrix's checkbox, not above the first report as a row of its own. The counted
 * body opens straight on its first report: the two grey paragraphs above it
 * went on 19 Sep 2026, along with `CountedLead` and `buildCountedLead()`. One
 * of the four things the second said was a real warning — that a window past
 * the archive point reaches a file that could not be read, so the older end of
 * the counts may be short — and there is nothing saying it now.
 *
 * The counted reports were HTML strings handed to `dangerouslySetInnerHTML`
 * until 13 Sep 2026, built by four functions in `kanban/js/12-reports.js` that
 * the drawer and Plans also use — `mdBlocks()`, `mdInline()` and the three
 * report builders. `mdBlocks()` and `mdInline()` stay exactly that: shared
 * Markdown rendering, used well beyond this file. The three report builders did
 * not need to be — nothing outside this file ever called them — so they are
 * `ReportsBlocks.tsx` now, components taking the data `12-reports.js` still
 * computes rather than the markup it used to build from it. A finished task's
 * title and a written report's summary arrive as plain strings and Tenon's
 * `Markdown` draws them (InlineMd.tsx), since 26 Sep 2026.
 *
 * Since 23 Dec 2026 both are panels of a sheet, as Binder's Overview draws
 * its own (components/sheet-panel.tsx), rather than columns of a Tenon board.
 * The column heads' hooks stay on them. The Completed figure that opened the
 * counted body went up into Overview's row of figures, where it leads.
 */
import type { ReactNode } from 'react'
import { Alert, AlertDescription, AlertTitle, Spinner } from '@tiagopedras/tenon-v1/react'
import { cn } from '@/lib/utils'
import { SheetPanel } from '@/components/sheet-panel'
import { InlineMd } from './InlineMd'
import {
  CompletedByCategory, RecentAccomplishments, WeeklyTrend,
  type CompletedByCategoryData, type RecentAccomplishmentsData, type WeeklyTrendProps,
} from './ReportsBlocks'

export interface ReportWindow {
  id: string
  label: string
  short: string
}

export interface WrittenReport {
  title: string
  date?: string
  covers?: string
  topic?: string
  /** One line of inline Markdown, as the report's frontmatter holds it. */
  summary?: string
  url: string
}

export interface ReportsColumnsProps {
  windows: ReportWindow[]
  window: string
  onWindow: (id: string) => void
  /** What span the picker is currently showing, in words or as a date range. */
  range: string
  /** The three counted reports, as data. See the note above. */
  completed: CompletedByCategoryData
  recent: RecentAccomplishmentsData
  trend: WeeklyTrendProps
  /** null while /reports.json is out. */
  written: WrittenReport[] | null
  writtenError?: { kind: 'stale-helper' | 'unreadable'; detail?: string } | null
  onOpen: (r: WrittenReport) => void
}

/* A row of buttons rather than a dropdown: this governs every report in the
   column, so the seven windows are worth reading at a glance instead of being
   one click away behind the one currently chosen. The shared `.tabs` object at
   its small size, which the suites pin, drawn as Binder's segmented control
   (data-slot, theme/overview-looks.css). */
function WindowPicker(props: { windows: ReportWindow[]; current: string; onPick: (id: string) => void }) {
  return (
    <span className="tabs small" id="reportWindow" role="group" aria-label="How far back to count" data-slot="segmented-control">
      {props.windows.map(w => (
        <button
          key={w.id}
          type="button"
          className={'tab' + (w.id === props.current ? ' on' : '')}
          data-window={w.id}
          data-state={w.id === props.current ? 'checked' : 'unchecked'}
          aria-pressed={w.id === props.current}
          title={w.label}
          onClick={() => props.onPick(w.id)}
        >{w.short}</button>
      ))}
    </span>
  )
}

function WrittenRow(props: { report: WrittenReport; onOpen: () => void }) {
  const r = props.report
  const when = [r.covers ? 'Covers ' + r.covers : '', r.topic || ''].filter(Boolean).join(' · ')
  return (
    <article className="repitem" data-report={r.url}>
      <button className="rephead" data-report-open={r.url} onClick={props.onOpen}>
        <span className="reptitle">{r.title}</span>
        {r.date ? <span className="repdate">{r.date}</span> : null}
      </button>
      {when ? <div className="repmeta">{when}</div> : null}
      {r.summary
        ? <div className="repsum"><InlineMd text={r.summary} /></div>
        : null}
    </article>
  )
}

/* Tasks finished, a panel of Overview's row: the window picker first in its
   body, then the counted reports, each a block of the panel under a hairline. */
export function TasksFinishedPanel(props: ReportsColumnsProps & { className?: string }) {
  const { windows, window: current, onWindow, range, completed, recent, trend, className } = props
  return (
    <SheetPanel
      title="Tasks finished"
      className={cn('reportsview prose', className)}
      /* The head says how many, the same as every panel on this row that
         holds a countable thing. The reports below break that one number down
         by bucket, by week and by task. */
      count={completed.total}
      desc="Everything ticked off inside the window, by bucket, by task and by week."
    >
      <div className="repwindow">
        <WindowPicker windows={windows} current={current} onPick={onWindow} />
        <span className="repdates" id="repDates">{range}</span>
      </div>
      <div id="countedOut" className="flex flex-col xl:-mx-4 xl:grid xl:grid-cols-3">
        <section data-slot="report-block" className="repblock"><CompletedByCategory {...completed} /></section>
        <section data-slot="report-block" className="repblock"><WeeklyTrend {...trend} /></section>
        <section data-slot="report-block" className="repblock"><RecentAccomplishments {...recent} /></section>
      </div>
    </SheetPanel>
  )
}

/* Written reports, the Reports page's one panel: a row a report. */
export function WrittenReportsPanel(props: ReportsColumnsProps) {
  const { written, writtenError, onOpen } = props

  let body: ReactNode
  if (writtenError) {
    body = writtenError.kind === 'stale-helper'
      ? (
        <Alert variant="destructive"><AlertTitle>The board helper needs restarting.</AlertTitle><AlertDescription>
          It is running, but it is an older copy that does not know about reports yet.
        </AlertDescription></Alert>
      )
      : <Alert variant="destructive"><AlertDescription>Could not read the report list. {writtenError.detail}</AlertDescription></Alert>
  } else if (written === null) {
    body = <div className="loading-state"><Spinner size="md" label="Loading" /></div>
  } else if (!written.length) {
    body = (
      <div className="empty">
        Nothing written yet. Reports are Markdown files in <code>data/reports/</code>, and asking
        Claude for one is how they get there.
      </div>
    )
  } else {
    body = written.map(r => (
      <WrittenRow key={r.url} report={r} onOpen={() => onOpen(r)} />
    ))
  }

  return (
    <SheetPanel
      id="writtenCol"
      title="Written reports"
      className="reportsview written prose"
      // No count rather than a 0 that would be wrong for a second.
      count={written === null ? '' : written.length}
      desc={
        <>
          What moved and what it means, rather than what was ticked. Ask Claude for one and it
          lands in the <code>data/reports/</code> folder.
        </>
      }
    >
      <div id="writtenOut" className="sheetrows">{body}</div>
    </SheetPanel>
  )
}
