import type { CSSProperties, ReactNode } from 'react'
import { exceedsContract, getSite, shiftEnd, shiftRange, shiftsOn, weeklyHours } from '../domain/schedule'
import { formatHours, formatTime } from '../domain/time'
import type { Employee, ScheduleData, Shift } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { firstName, shortSiteName } from './format'

const DAY_START = 5 * 60
const DAY_END = 21 * 60
const SPAN = DAY_END - DAY_START
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => DAY_START / 60 + i)

interface Props {
  data: ScheduleData
  date: string
  isPast: boolean
  compact: boolean
  highlight: string[]
  highlightEmployees: string[]
  onShiftClick: (shiftId: string) => void
  onMarkAbsent: (employeeId: string) => void
}

const pct = (min: number) => `${(min / SPAN) * 100}%`

export function ScheduleBoard({ data, date, isPast, compact, highlight, highlightEmployees, onShiftClick, onMarkAbsent }: Props) {
  const dayShifts = shiftsOn(data, date)
  const rowOf = (s: Shift) => s.employeeId ?? s.openedFrom ?? null
  const open = dayShifts.filter((s) => rowOf(s) === null)
  const block = (s: Shift) => <ShiftBlock key={s.id} data={data} shift={s} highlighted={highlight.includes(s.id)} onClick={onShiftClick} />

  return (
    <section className={`board${compact ? ' is-compact' : ''}`} aria-labelledby="board-title">
      <div className="side-head">
        <h2 id="board-title">{compact ? 'Päivä taustalla' : 'Päivän vuorot'}</h2>
        <span className="muted small">{dayShifts.length} vuoroa</span>
      </div>
      <div className="axis" aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h} style={{ left: pct(h * 60 - DAY_START) }}>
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
            <div className="track">{open.map(block)}</div>
          </div>
        )}
        {data.employees.map((e) => (
          <EmployeeRow
            key={e.id}
            data={data}
            employee={e}
            date={date}
            compact={compact}
            canMarkAbsent={!isPast}
            highlighted={highlightEmployees.includes(e.id)}
            onMarkAbsent={onMarkAbsent}
          >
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

interface RowProps {
  data: ScheduleData
  employee: Employee
  date: string
  compact: boolean
  canMarkAbsent: boolean
  highlighted: boolean
  onMarkAbsent: (employeeId: string) => void
  children: ReactNode
}

function EmployeeRow({ data, employee, date, compact, canMarkAbsent, highlighted, onMarkAbsent, children }: RowProps) {
  const hours = weeklyHours(data, employee.id)
  const over = exceedsContract(hours, employee)
  const absence = data.absences.find((a) => a.employeeId === employee.id && a.date === date)

  return (
    <div className={`row${highlighted ? ' is-highlighted' : ''}${absence ? ' is-absent' : ''}`} role="listitem" aria-label={employee.name}>
      <div className="who">
        {compact ? firstName(employee.name) : employee.name}
        {absence ? (
          <small className="red">
            {absence.reason === 'sairas' ? 'Sairas' : 'Poissa'}
            {absence.fromMin > 0 && ` klo ${formatTime(absence.fromMin)} alkaen`}
          </small>
        ) : (
          <small className={over ? 'amber' : undefined} title="Viikon tunnit / sopimustunnit">
            {formatHours(hours)} / {formatHours(employee.contractHoursWeek)}
          </small>
        )}
        {!compact && !absence && canMarkAbsent && (
          <button type="button" className="link absent-btn" onClick={() => onMarkAbsent(employee.id)} aria-label={`Merkitse poissa: ${employee.name}`}>
            Merkitse poissa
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
  highlighted: boolean
  onClick: (id: string) => void
}

function ShiftBlock({ data, shift, highlighted, onClick }: ShiftBlockProps) {
  const site = getSite(data, shift.siteId)
  const issues = shift.status === 'done' ? [] : validateShift(data, shift)
  const error = hasErrors(issues)
  const warn = !error && issues.length > 0
  const kind = shift.employeeId === null ? 'open' : shift.status === 'done' ? 'done' : 'planned'
  const range = shiftRange(shift)
  const start = Math.max(shift.start, DAY_START)
  const end = Math.min(shiftEnd(shift), DAY_END)
  const style: CSSProperties = { left: pct(start - DAY_START), width: pct(end - start) }
  return (
    <>
      <button
        type="button"
        className={`blk blk-${kind}${error ? ' has-error' : ''}${warn ? ' has-warning' : ''}${highlighted ? ' is-highlighted' : ''}${shift.customerNotice ? ' is-notified' : ''}`}
        style={style}
        onClick={() => onClick(shift.id)}
        title={`${site.name} ${range}${shift.customerNotice ? ', asiakkaalle ilmoitettava' : ''}`}
        aria-label={`${site.name} ${range}${kind === 'done' ? ', valmis' : ''}${kind === 'open' ? ', avoin' : ''}${error ? ', ristiriita' : ''}${warn ? ', varoitus' : ''}`}
      >
        {shortSiteName(site.name)}
      </button>
      <span className="blk-time" style={{ left: style.left }} aria-hidden="true">
        {formatTime(shift.start)}
      </span>
      <span className="blk-time is-end" style={{ right: pct(DAY_END - end) }} aria-hidden="true">
        {formatTime(shiftEnd(shift))}
      </span>
    </>
  )
}
