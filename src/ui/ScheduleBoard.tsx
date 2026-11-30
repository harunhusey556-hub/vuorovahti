import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { absenceLabel, exceedsContract, getEmployee, getShift, getSite, shiftRange, shiftsOn, weeklyHours } from '../domain/schedule'
import { formatHours, formatRange, formatTime } from '../domain/time'
import type { Employee, ScheduleData, Shift } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { capitalize } from './format'
import { useShiftDrag, type DragTarget } from './useShiftDrag'

interface Props {
  data: ScheduleData
  date: string
  nowMin: number | undefined
  canEdit: boolean
  highlight: string[]
  highlightEmployees: string[]
  onShiftClick: (shiftId: string) => void
  onMoveShift: (target: DragTarget) => void
  onEmployeeClick: (employeeId: string) => void
  onMarkAbsent: (employeeId: string) => void
  onClearAbsence: (employeeId: string) => void
}

// Arvio lohkoon mahtuvasta tekstistä: Inter 12 px lihavoituna vie noin 6,6 px merkiltä ja 11 px kellonaika
// noin 5,6 px, reunat ja täyte 10 px.
const fits = (text: string, px: number, perChar = 6.6) => text.length * perChar + 10 <= px

function twoLines(text: string, px: number): [string, string] | null {
  const words = text.split(' ')
  for (let i = 1; i < words.length; i++) {
    const lines: [string, string] = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    if (lines.every((line) => fits(line, px))) return lines
  }
  return null
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export function ScheduleBoard({ data, date, nowMin, canEdit, highlight, highlightEmployees, onShiftClick, onMoveShift, ...actions }: Props) {
  const [axisRef, trackWidth] = useWidth()
  // Asiakkaiden aikaikkunat rajaavat vuorot, joten akseli kattaa kaikki vuorot.
  const dayStart = Math.floor(Math.min(...data.sites.map((s) => s.window.start)) / 60) * 60
  const dayEnd = Math.ceil(Math.max(...data.sites.map((s) => s.window.end)) / 60) * 60
  const span = dayEnd - dayStart
  const pct = (min: number) => `${(min / span) * 100}%`
  const hours = Array.from({ length: span / 60 + 1 }, (_, i) => dayStart / 60 + i)
  const dayShifts = shiftsOn(data, date)
  const rowOf = (s: Shift) => s.employeeId ?? s.openedFrom ?? null
  const open = dayShifts.filter((s) => rowOf(s) === null)
  const showNow = nowMin !== undefined && nowMin > dayStart && nowMin < dayEnd
  const nowLine = showNow && <i className="now" style={{ left: pct(nowMin - dayStart) }} />
  const { target, handlers } = useShiftDrag({ dayStart, span, onDrop: onMoveShift })
  const scrollRef = useRef<HTMLDivElement>(null)
  // Kapealla näytöllä aikajana vierii sivuttain; aloitetaan nykyhetken kohdalta.
  const scrollToNow = useEffectEvent(() => {
    const el = scrollRef.current
    if (!el || nowMin === undefined || el.scrollWidth <= el.clientWidth) return
    el.scrollLeft = ((nowMin - dayStart) / span) * el.scrollWidth - el.clientWidth / 4
  })
  useEffect(() => scrollToNow(), [date])

  // Mobiiliselaimet piilottavat vierityspalkin, joten näytetään oma: missä kohtaa päivää ollaan.
  const [view, setView] = useState({ start: 0, size: 1 })
  const measureView = () => {
    const el = scrollRef.current
    if (!el) return
    const scrolls = getComputedStyle(el).overflowX !== 'visible'
    setView({ start: el.scrollLeft / el.scrollWidth, size: scrolls ? el.clientWidth / el.scrollWidth : 1 })
  }
  useEffect(measureView, [trackWidth])
  const scrubTo = (e: PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || (e.type === 'pointermove' && !e.currentTarget.hasPointerCapture(e.pointerId))) return
    const rect = e.currentTarget.getBoundingClientRect()
    el.scrollLeft = ((e.clientX - rect.left) / rect.width) * el.scrollWidth - el.clientWidth / 2
  }
  const dragged = target && getShift(data, target.shiftId)
  const draft = dragged && { ...dragged, employeeId: target.employeeId, start: target.start }
  const draftIssues = draft ? validateShift(data, draft) : []
  const draftState = hasErrors(draftIssues) ? 'error' : draftIssues.length > 0 ? 'warn' : 'ok'
  const ghost = draft && (
    <div
      className={`blk blk-ghost is-${draftState}`}
      style={{ left: pct(draft.start - dayStart), width: pct(draft.durationMin) }}
      aria-hidden="true"
    >
      {[shiftRange(draft), formatTime(draft.start)].find((t) => fits(t, (trackWidth * draft.durationMin) / span, 5.6))}
    </div>
  )

  const block = (s: Shift) => (
    <ShiftBlock
      key={s.id}
      data={data}
      shift={s}
      left={pct(s.start - dayStart)}
      width={pct(s.durationMin)}
      px={(trackWidth * s.durationMin) / span}
      highlighted={highlight.includes(s.id)}
      dragging={target?.shiftId === s.id}
      drag={canEdit && s.status !== 'done' ? handlers(s) : undefined}
      onClick={onShiftClick}
    />
  )

  return (
    <section
      className="board"
      aria-labelledby="board-title"
      style={{ '--hour': `${(60 / span) * 100}%` } as CSSProperties}
    >
      <div className="side-head">
        <h2 id="board-title">Päivän vuorot</h2>
        <span className="muted small">
          {dayShifts.length} vuoroa
          {canEdit && (
            <>
              {' · '}
              <span className="on-mouse">siirrä vetämällä</span>
              <span className="on-touch">siirrä pitkällä painalluksella</span>
            </>
          )}
        </span>
      </div>
      {view.size < 1 && (
        <div
          className="scrollbar"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrubTo(e)
          }}
          onPointerMove={scrubTo}
        >
          <i style={{ left: `${view.start * 100}%`, width: `${view.size * 100}%` }} />
        </div>
      )}
      <div className="board-scroll" ref={scrollRef} onScroll={measureView}>
        <div className="board-grid">
          <div className="axis" aria-hidden="true" ref={axisRef}>
            {hours.map((h) => (
              <span key={h} style={{ left: pct(h * 60 - dayStart) }}>
                {h}
              </span>
            ))}
            {showNow && (
              <b className="now-label" style={{ left: pct(nowMin - dayStart) }}>
                Nyt {formatTime(nowMin)}
              </b>
            )}
          </div>
          <div className="rows" role="list" aria-label="Vuorot työntekijöittäin">
            {open.length > 0 && (
              <div className="row is-open" role="listitem" aria-label="Avoimet vuorot">
                <div className="who">
                  Avoimet
                  <small>{open.length} ilman tekijää</small>
                </div>
                <div className="track">
                  {nowLine}
                  {open.map(block)}
                </div>
              </div>
            )}
            {data.employees.map((e) => (
              <EmployeeRow key={e.id} data={data} employee={e} date={date} canEdit={canEdit} highlighted={highlightEmployees.includes(e.id)} {...actions}>
                {nowLine}
                {dayShifts.filter((s) => rowOf(s) === e.id).map(block)}
                {target?.employeeId === e.id && ghost}
              </EmployeeRow>
            ))}
          </div>
        </div>
      </div>
      <div className="key" aria-hidden="true">
        <span><i />Suunniteltu</span>
        <span><i className="k-done" />Valmis</span>
        <span><i className="k-open" />Avoin</span>
        <span><i className="k-warn" />Varoitus</span>
        <span><i className="k-error" />Ristiriita</span>
      </div>
      {draft && (
        <p className={`drag-status is-${draftState}`} role="status">
          <b>
            {getEmployee(data, draft.employeeId).name} {formatRange(draft.start, draft.start + draft.durationMin)}
          </b>
          {draftIssues[0]?.message ?? 'Sopii'}
        </p>
      )}
    </section>
  )
}

interface RowProps extends Pick<Props, 'onEmployeeClick' | 'onMarkAbsent' | 'onClearAbsence'> {
  data: ScheduleData
  employee: Employee
  date: string
  canEdit: boolean
  highlighted: boolean
  children: ReactNode
}

function EmployeeRow({ data, employee, date, canEdit, highlighted, onEmployeeClick, onMarkAbsent, onClearAbsence, children }: RowProps) {
  const hours = weeklyHours(data, employee.id)
  const over = exceedsContract(hours, employee)
  const absence = data.absences.find((a) => a.employeeId === employee.id && a.date === date)

  return (
    <div
      className={`row${highlighted ? ' is-highlighted' : ''}${absence ? ' is-absent' : ''}`}
      role="listitem"
      aria-label={employee.name}
      data-row={employee.id}
    >
      <div className="who">
        <button type="button" className="who-name" onClick={() => onEmployeeClick(employee.id)} title="Näytä tiedot">
          {employee.name}
        </button>
        {absence ? (
          <small className="red">{capitalize(absenceLabel(absence))}</small>
        ) : (
          <small className={over ? 'amber' : undefined} title="Viikon tunnit / sopimustunnit">
            {formatHours(hours)} / {formatHours(employee.contractHoursWeek)}
          </small>
        )}
        {canEdit && (
          <button
            type="button"
            className="link row-action"
            onClick={() => (absence ? onClearAbsence : onMarkAbsent)(employee.id)}
            aria-label={`${absence ? 'Peru poissaolo' : 'Merkitse poissa'}: ${employee.name}`}
          >
            {absence ? 'Peru poissaolo' : 'Merkitse poissa'}
          </button>
        )}
      </div>
      <div className="track">{children}</div>
    </div>
  )
}

interface ShiftBlockProps {
  data: ScheduleData
  shift: Shift
  left: string
  width: string
  px: number
  highlighted: boolean
  dragging: boolean
  drag: ReturnType<ReturnType<typeof useShiftDrag>['handlers']> | undefined
  onClick: (id: string) => void
}

function ShiftBlock({ data, shift, left, width, px, highlighted, dragging, drag, onClick }: ShiftBlockProps) {
  const site = getSite(data, shift.siteId)
  const issues = shift.status === 'done' ? [] : validateShift(data, shift)
  const error = hasErrors(issues)
  const warn = !error && issues.length > 0
  const kind = shift.status === 'done' ? 'done' : shift.employeeId === null ? 'open' : 'planned'
  const range = shiftRange(shift)
  const state = [
    kind === 'done' && (shift.employeeId ? 'valmis' : shift.openReason?.toLowerCase()),
    kind === 'open' && 'avoin',
    shift.customerNotice && 'asiakkaalle ilmoitettava',
    error && 'ristiriita',
    warn && 'varoitus',
  ].filter(Boolean)
  const label = [`${site.name} ${range}`, ...state].join(', ')
  const name = fits(site.name, px) ? [site.name] : (twoLines(site.name, px) ?? [site.shortName])
  const time = [range, formatTime(shift.start)].find((t) => fits(t, px, 5.6))
  return (
    <button
      type="button"
      className={`blk blk-${kind}${error ? ' has-error' : ''}${warn ? ' has-warning' : ''}${highlighted ? ' is-highlighted' : ''}${shift.customerNotice ? ' is-notified' : ''}${drag ? ' is-draggable' : ''}${dragging ? ' is-dragging' : ''}`}
      style={{ left, width }}
      {...drag}
      onClick={() => onClick(shift.id)}
      title={label}
      aria-label={label}
    >
      {name.map((line) => (
        <span key={line}>{line}</span>
      ))}
      {time && <small>{time}</small>}
    </button>
  )
}
