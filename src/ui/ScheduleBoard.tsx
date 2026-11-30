import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { absenceLabel, exceedsContract, getSite, shiftEnd, shiftRange, shiftsOn, weeklyHours } from '../domain/schedule'
import { formatHours, formatTime } from '../domain/time'
import type { Employee, ScheduleData, Shift } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { capitalize } from './format'

interface Props {
  data: ScheduleData
  date: string
  nowMin: number | undefined
  canEdit: boolean
  highlight: string[]
  highlightEmployees: string[]
  onShiftClick: (shiftId: string) => void
  onEmployeeClick: (employeeId: string) => void
  onMarkAbsent: (employeeId: string) => void
  onClearAbsence: (employeeId: string) => void
}

// Arvio lohkoon mahtuvasta tekstistä: Inter 12 px lihavoituna vie noin 6,6 px merkiltä.
const fits = (text: string, px: number) => text.length * 6.6 + 6 <= px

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

export function ScheduleBoard({ data, date, nowMin, canEdit, highlight, highlightEmployees, onShiftClick, ...actions }: Props) {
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
  const nowLine = nowMin !== undefined && nowMin > dayStart && nowMin < dayEnd && (
    <i className="now" style={{ left: pct(nowMin - dayStart) }} title={`Nyt ${formatTime(nowMin)}`} />
  )

  // Kun vuoro jatkuu suoraan toisena lohkona samalla rivillä, yhteistä kellonaikaa ei toisteta.
  const adjoins = (s: Shift, at: number, edge: (o: Shift) => number) =>
    dayShifts.some((o) => o !== s && rowOf(o) === rowOf(s) && edge(o) === at)

  const block = (s: Shift) => (
    <ShiftBlock
      key={s.id}
      data={data}
      shift={s}
      left={pct(s.start - dayStart)}
      width={pct(s.durationMin)}
      right={pct(dayEnd - shiftEnd(s))}
      times={[!adjoins(s, s.start, shiftEnd), !adjoins(s, shiftEnd(s), (o) => o.start)]}
      px={(trackWidth * s.durationMin) / span}
      highlighted={highlight.includes(s.id)}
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
        <span className="muted small">{dayShifts.length} vuoroa</span>
      </div>
      <div className="axis" aria-hidden="true" ref={axisRef}>
        {hours.map((h) => (
          <span key={h} style={{ left: pct(h * 60 - dayStart) }}>
            {h}
          </span>
        ))}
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
          </EmployeeRow>
        ))}
      </div>
      <div className="key" aria-hidden="true">
        <span><i />Suunniteltu</span>
        <span><i className="k-done" />Valmis</span>
        <span><i className="k-open" />Avoin</span>
        <span><i className="k-warn" />Varoitus</span>
        <span><i className="k-error" />Ristiriita</span>
      </div>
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
    <div className={`row${highlighted ? ' is-highlighted' : ''}${absence ? ' is-absent' : ''}`} role="listitem" aria-label={employee.name}>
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
  right: string
  times: [start: boolean, end: boolean]
  px: number
  highlighted: boolean
  onClick: (id: string) => void
}

function ShiftBlock({ data, shift, left, width, right, times, px, highlighted, onClick }: ShiftBlockProps) {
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
  const lines = fits(site.name, px) ? null : twoLines(site.name, px)
  return (
    <>
      <button
        type="button"
        className={`blk blk-${kind}${error ? ' has-error' : ''}${warn ? ' has-warning' : ''}${highlighted ? ' is-highlighted' : ''}${shift.customerNotice ? ' is-notified' : ''}${lines ? ' is-tall' : ''}`}
        style={{ left, width }}
        onClick={() => onClick(shift.id)}
        title={label}
        aria-label={label}
      >
        {lines ? (
          <>
            {lines[0]}
            <br />
            {lines[1]}
          </>
        ) : fits(site.name, px) ? (
          site.name
        ) : (
          site.shortName
        )}
      </button>
      {times[0] && (
        <span className="blk-time" style={{ left }} aria-hidden="true">
          {formatTime(shift.start)}
        </span>
      )}
      {times[1] && (
        <span className="blk-time is-end" style={{ right }} aria-hidden="true">
          {formatTime(shiftEnd(shift))}
        </span>
      )}
    </>
  )
}
