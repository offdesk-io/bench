/* The body of the Timeline's one column: the scale, one lane per bucket,
 * and the legend under them.
 *
 * It was `timelineSection()` returning one string, wired after the paint by
 * `wireTimelineDrag()` finding nodes by selector. `timelineSection()` in
 * kanban/js/18-timeline.js still decides everything, which tasks are dated,
 * where each mark sits in pixels, which lanes are open, and hands the answer
 * over as data; this only draws it. Every drag handler is a prop now, and the
 * handlers themselves still live in 18-timeline.js, since each one reads or
 * writes the document.
 *
 * Row reorder is the one drag that is not a prop. It stays on Tenon's
 * `bindReorder`, bound once to each lane's `<details>` through a ref, because
 * a lane's rows are not one flat list (a task's steps sit between it and the
 * next task) and `bindReorder` already knows to skip them by selector.
 *
 * Class names and `data-*` attributes are what they were. `data-open`,
 * `data-tlsort`, `data-tltoggle` and `data-tltoggleall` are read by the delegated click listener
 * in kanban/js/25-archiving.js, `data-tlcollapse` by the toggle listener in
 * kanban/js/19-drawer.js, and `data-dayoffset` by `setTlLabelWidth()`, which
 * moves the gridlines during a resize without a render.
 */
import { useEffect, useRef } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { ColumnEmpty, bindReorder } from '@tiagopedras/tenon'
import { InlineMd } from './InlineMd'

export type TimelineDragKind = 'move' | 'start' | 'due'

export interface TimelineMark {
  kind: 'bar' | 'milestone' | 'span'
  /** On a milestone, set when the date it sits on is a start with no due:
   *  drawn outlined, and dragging it moves the start. */
  start?: boolean
  left: number
  /** On a milestone, the width of its day column, where its edge handles sit. */
  width?: number
  /** `dueInfo()`'s class, when a date makes the mark urgent. */
  dueCls?: string
  title: string
  /** What dragging the mark itself does. Null on a step's mark, which the
   *  timeline never reschedules. */
  drag: TimelineDragKind | null
  /** A handle at each end: start on the left, due on the right. Every
   *  task's mark has them; a step's has none. */
  handles: boolean
  /** It began before the scale does: cut at the left edge, with no start handle. */
  cut?: boolean
  /** Its date is before the scale's start: drawn at the left edge, with the
   *  real date kept in its title, since the scale does not go back for it. */
  edge?: boolean
}

export interface TimelineRow {
  id: string
  /** The title as written, inline Markdown and all. */
  title: string
  /** A step nested under its task: thinner, no grip, no chevron. */
  sub: boolean
  /** Whether its mark and track take a drag. False only on a step written
      before sub-tasks had ids of their own, which has nothing to write to. */
  draggable: boolean
  blocked: boolean
  /** Absent on a step, which has never carried a colour of its own. */
  color?: string
  mark: TimelineMark | null
  /** How many dated steps the task has; a chevron shows only when some do. */
  steps: number
  expanded: boolean
}

export interface TimelineLane {
  bucket: string
  color: string
  collapseKey: string
  open: boolean
  /** How many tasks, not counting the step rows in `rows`. */
  count: number
  /** Tasks in lane order, each followed by its steps when expanded. */
  rows: TimelineRow[]
}

export interface TimelineScale {
  dayPx: number
  trackWidth: number
  labelWidth: number
  months: { offset: number, label: string }[]
  weeks: { offset: number, n: number }[]
  weekends: { offset: number }[]
  /** Half a day in, so the line runs down the middle of today's column. */
  todayOffset: number
}

export interface TimelineModel {
  /** Null only when nothing at all is open — an undated task still gets a
   *  lane row with an empty track, so a scale to draw it against exists as
   *  long as anything open exists, dated or not. */
  scale: TimelineScale | null
  /** Whether any task has steps, and whether every one of them is showing. */
  hasSteps: boolean
  allExpanded: boolean
  lanes: TimelineLane[]
  /** One per lane on screen, for the legend's striped bucket swatch. */
  legendColors: string[]
}

/** Every drag the view has. The body is the `.tlbody` the pointer is over,
 *  since each handler measures days against it. */
export interface TimelineHandlers {
  onScalePointerMove: (e: PointerEvent<HTMLElement>, body: HTMLElement) => void
  onScalePointerLeave: () => void
  onMarkPointerDown: (e: PointerEvent<HTMLElement>, id: string, kind: TimelineDragKind) => void
  onTrackPointerDown: (e: PointerEvent<HTMLElement>, id: string) => void
  onResizePointerDown: (e: PointerEvent<HTMLElement>, scroll: HTMLElement) => void
  onResizeReset: () => void
  onReorderStart: () => void
  onReorderEnd: () => void
  /** The lane's task ids in their new order. */
  onReorder: (bucket: string, ids: string[]) => void
}

export interface TimelineBodyProps {
  model: TimelineModel
  /** A backup preview, or the demo: nothing sorts, drags or reorders. */
  locked: boolean
  /** Null when locked. */
  handlers: TimelineHandlers | null
}

const bc = (color: string | undefined, extra?: CSSProperties) =>
  ({ ['--bc' as string]: color, ...extra } as CSSProperties)

function Mark({ row, h }: { row: TimelineRow, h: TimelineHandlers | null }) {
  const m = row.mark
  if (!m) return null
  const drag = m.drag
  const down = (kind: TimelineDragKind) => h
    ? { onPointerDown: (e: PointerEvent<HTMLElement>) => h.onMarkPointerDown(e, row.id, kind) }
    : {}
  const dragAttrs = drag ? { 'data-tlrow': row.id, 'data-tldrag': drag, ...down(drag) } : {}
  if (m.kind === 'milestone') {
    const diamond = (
      <div className={'tlmilestone' + (m.start ? ' tlstartonly' : '') + (m.edge ? ' tledge' : '') + (m.dueCls ? ' ' + m.dueCls : '')}
        style={bc(row.color, { left: m.left + 'px' })}
        data-open={row.id} {...dragAttrs} title={m.title} />
    )
    if (!m.handles) return diamond
    /* Beside the diamond rather than in it, since it is turned 45°. The left
       one sets the start and the right one the due, so on either diamond one
       of them moves the date it has and the other draws out the one it lacks. */
    return (
      <>
        {diamond}
        <span className="tlhandle tlmhandle tlhandle-l" style={bc(row.color, { left: m.left + 'px' })}
          data-tlrow={row.id} data-tldrag="start" title="Drag to set a start date" {...down('start')} />
        <span className="tlhandle tlmhandle tlhandle-r" style={bc(row.color, { left: (m.left + (m.width || 0) - 7) + 'px' })}
          data-tlrow={row.id} data-tldrag="due" {...down('due')} />
      </>
    )
  }
  return (
    <div className={'tlbar' + (m.kind === 'span' ? ' tlspan' : '') + (m.cut ? ' tlcut' : '') + (m.dueCls ? ' ' + m.dueCls : '')}
      style={bc(row.color, { left: m.left + 'px', width: m.width + 'px' })}
      data-open={row.id} {...dragAttrs} title={m.title}>
      {m.handles ? (
        <>
          {m.cut ? null : <span className="tlhandle tlhandle-l" data-tlrow={row.id} data-tldrag="start" {...down('start')} />}
          <span className="tlhandle tlhandle-r" data-tlrow={row.id} data-tldrag="due" {...down('due')} />
        </>
      ) : null}
    </div>
  )
}

/* The title column's drag handle, one in every label cell. A label cell is
   sticky, so the handle stays on screen however far the dates are scrolled
   sideways, which a single handle in the header never did: the header's cell
   scrolled away with the dates and took it along. Together the cells make one
   handle the full height of the column's edge. */
function ResizeGrip({ h, id }: { h: TimelineHandlers | null, id?: string }) {
  if (!h) return null
  return (
    <div className="tlresize" id={id} title="Drag to resize the title column · double-click to reset"
      onPointerDown={(e: PointerEvent<HTMLElement>) => {
        const scroll = e.currentTarget.closest('.tlscroll') as HTMLElement | null
        if (scroll) h.onResizePointerDown(e, scroll)
      }}
      onDoubleClick={e => { e.preventDefault(); h.onResizeReset() }}
      /* On a lane header, the click that ends a drag would toggle the lane. */
      onClick={e => { e.preventDefault(); e.stopPropagation() }} />
  )
}

function Row({ row, bucket, scale, locked, h }: {
  row: TimelineRow, bucket: string, scale: TimelineScale, locked: boolean, h: TimelineHandlers | null
}) {
  const sub = row.sub
  /* Only a task with steps gets a chevron, and only its own click toggles
     them; the title stays a plain click to open. */
  const chevron = !sub && row.steps ? (
    <button type="button" className={'tlchevron' + (row.expanded ? ' open' : '')} data-tltoggle={row.id}
      title={(row.expanded ? 'Hide' : 'Show') + ' ' + row.steps + ' step' + (row.steps > 1 ? 's' : '')}>
      {'›'}
    </button>
  ) : (sub ? null : <span className="tlchevron ph" />)
  const grip = sub ? null : <span className={'tlgrip' + (locked ? ' ph' : '')}>{'⋮⋮'}</span>
  return (
    <div className={'tlrow' + (sub ? ' tlsub' : '') + (row.blocked ? ' blocked' : '')}
      {...(sub ? {} : { 'data-tlreorder': row.id, style: bc(row.color) })}>
      <div className="tllabel" {...(sub || locked ? {} : { title: 'Drag to reorder within ' + bucket })}>
        {grip}{chevron}
        <span className="tllabeltext" data-open={row.id} title={row.title}><InlineMd text={row.title} /></span>
        <ResizeGrip h={h} />
      </div>
      <div className="tltrack" style={{ width: scale.trackWidth + 'px' }}
        {...(row.draggable && h ? { onPointerDown: (e: PointerEvent<HTMLElement>) => h.onTrackPointerDown(e, row.id) } : {})}>
        <Mark row={row} h={row.draggable ? h : null} />
      </div>
    </div>
  )
}

function Lane({ lane, scale, locked, h }: {
  lane: TimelineLane, scale: TimelineScale, locked: boolean, h: TimelineHandlers | null
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  /* The latest handlers and rows, read by listeners bound once per lane. */
  const live = useRef({ h, lane })
  live.current = { h, lane }
  const armed = !!h

  useEffect(() => {
    const group = ref.current
    if (!group || !armed) return
    const start = () => live.current.h?.onReorderStart()
    const end = () => live.current.h?.onReorderEnd()
    group.addEventListener('dragstart', start)
    group.addEventListener('dragend', end)
    /* One bindReorder per lane, so a row can only land among its own bucket's
       rows. It stops its own dragover and drop at the lane, which is what keeps
       a row drop from reaching the scale's drop and being read as a date. */
    const unbind = bindReorder(group, {
      item: '.tlrow[data-tlreorder]',
      grip: '.tllabel',
      keyOf: el => el.dataset.tlreorder ?? '',
      onMove: (id, beforeId) => {
        const { h: hh, lane: l } = live.current
        const ids = l.rows.filter(r => !r.sub && r.id !== id).map(r => r.id)
        const at = beforeId == null ? ids.length : ids.indexOf(beforeId)
        ids.splice(at < 0 ? ids.length : at, 0, id)
        hh?.onReorder(l.bucket, ids)
      },
    })
    return () => {
      unbind()
      group.removeEventListener('dragstart', start)
      group.removeEventListener('dragend', end)
    }
  }, [armed])

  return (
    <details ref={ref} className="tllanegroup" data-tlcollapse={lane.collapseKey} open={lane.open}>
      <summary className="tlrow tllane">
        <div className="tllabel lanehead" style={bc(lane.color)}>
          <i className="dot" />{lane.bucket}<span className="lanecount">{lane.count}</span>
          {/* Same field a grip drag writes: a one-off sort, not a standing rule. */}
          {locked ? null : (
            <button type="button" className="tlsort" data-tlsort={lane.bucket}
              title="Sort this lane by earliest date — start, else due">Sort by date</button>
          )}
          <ResizeGrip h={h} />
        </div>
        <div className="tltrack" style={{ width: scale.trackWidth + 'px' }} />
      </summary>
      {/* A step carries its task's id, so its key needs its place as well. */}
      {lane.rows.map((row, i) => (
        <Row key={row.sub ? 'sub:' + row.id + ':' + i : row.id}
          row={row} bucket={lane.bucket} scale={scale} locked={locked} h={h} />
      ))}
    </details>
  )
}

/* Weekends, week lines and today's line are siblings of the rows rather than
   inside the header, so each spans every lane at once. Each non-sticky one
   carries its day offset for setTlLabelWidth() to reposition during a resize. */
function Header({ scale, h, hasSteps, allExpanded }: {
  scale: TimelineScale, h: TimelineHandlers | null, hasSteps: boolean, allExpanded: boolean
}) {
  const { dayPx, labelWidth, months, weeks, weekends, todayOffset, trackWidth } = scale
  return (
    <>
      <div className="tlrow tlheader">
        <div className="tllabel">
          <ResizeGrip h={h} id="tlResize" />
          {hasSteps && (
            <button type="button" className={'tltoggleall' + (allExpanded ? ' open' : '')} data-tltoggleall
              title={allExpanded ? 'Hide all sub-tasks' : 'Show all sub-tasks'}>
              {allExpanded ? 'Hide all sub-tasks' : 'Show all sub-tasks'}
            </button>
          )}
        </div>
        <div className="tltrack" style={{ width: trackWidth + 'px' }}>
          {months.map(m => (
            <span key={'m' + m.offset} className="tlmonth" style={{ left: m.offset * dayPx + 'px' }}>{m.label}</span>
          ))}
          {weeks.map(w => (
            <span key={'w' + w.offset} className="tlweeknum" style={{ left: w.offset * dayPx + 'px' }}>W{w.n}</span>
          ))}
          <span className="tltodaytick" style={{ left: todayOffset * dayPx + 'px' }} />
          <span className="tltodaylabel" style={{ left: todayOffset * dayPx + 'px' }} title="Today">today</span>
        </div>
      </div>
      {weekends.map(w => (
        <div key={'we' + w.offset} className="tlweekend"
          style={{ left: labelWidth + w.offset * dayPx + 'px', width: 2 * dayPx + 'px' }} />
      ))}
      {weeks.map(w => (
        <div key={'wl' + w.offset} className="tlweekline" data-dayoffset={w.offset}
          style={{ left: labelWidth + w.offset * dayPx + 'px' }} />
      ))}
      <div className="tltoday" data-dayoffset={todayOffset}
        style={{ left: labelWidth + todayOffset * dayPx + 'px' }} title="Today" />
    </>
  )
}

/* What the colours mean, under the scale. The bucket swatch is striped from
   the colours actually on screen, so it reads as "one of these". */
function Legend({ colors }: { colors: string[] }) {
  const stripe = colors.length
    ? 'linear-gradient(90deg,' + colors.map((c, i) =>
        c + ' ' + (i / colors.length * 100) + '%,' + c + ' ' + ((i + 1) / colors.length * 100) + '%'
      ).join(',') + ')'
    : 'var(--tenon-stroke-default)'
  const item = (bg: string, text: string, dim?: boolean) => (
    <span className="tllegitem"><i className={'tlswatch' + (dim ? ' dim' : '')} style={{ background: bg }} />{text}</span>
  )
  return (
    <div className="tllegend">
      {item(stripe, 'Its bucket’s colour')}
      {item('var(--tenon-status-over)', 'Due today, or overdue')}
      {item('var(--tenon-status-soon)', 'Due in the next 4 days')}
      {item(stripe, 'Waiting on a review or another task', true)}
    </div>
  )
}

export function TimelineBody({ model, locked, handlers: h }: TimelineBodyProps) {
  const body = useRef<HTMLDivElement>(null)
  const { scale, lanes, legendColors, hasSteps, allExpanded } = model
  if (!scale) return <ColumnEmpty>Nothing open on the list.</ColumnEmpty>

  const at = <E,>(fn: (e: E, b: HTMLElement) => void) => (e: E) => { if (body.current) fn(e, body.current) }
  const scrollProps = h ? {
    onPointerMove: at<PointerEvent<HTMLElement>>(h.onScalePointerMove),
    onPointerLeave: () => h.onScalePointerLeave(),
  } : {}

  return (
    <>
      <div className="tlscroll" {...scrollProps}>
        <div ref={body} className="tlbody" data-daypx={scale.dayPx}
          style={{ ['--tllabelw' as string]: scale.labelWidth + 'px', ['--tldaypx' as string]: scale.dayPx + 'px' } as CSSProperties}>
          <Header scale={scale} h={h} hasSteps={hasSteps} allExpanded={allExpanded} />
          {lanes.map(l => <Lane key={l.bucket} lane={l} scale={scale} locked={locked} h={h} />)}
        </div>
      </div>
      <Legend colors={legendColors} />
          </>
  )
}
