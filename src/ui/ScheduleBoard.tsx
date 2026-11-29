import type { CSSProperties } from 'react'
import { weeklyHours } from '../domain/hours'
import { getSite } from '../domain/lookup'
import { formatDayMonth, formatHours, formatRange, formatTime, weekdayLong } from '../domain/time'
import { regionName } from '../domain/travel'
import type { Employee, ScheduleData, Shift } from '../domain/types'
import { QUALIFICATION_LABELS, hasErrors, validateShift } from '../domain/validation'

const DAY_START = 5 * 60
const DAY_END = 21 * 60
const SPAN = DAY_END - DAY_START
const TICKS = [5, 7, 9, 11, 13, 15, 17, 19, 21]

interface Props {
  data: ScheduleData
  date: string
  isPast: boolean
  highlight: string[]
  highlightEmployees: string[]
  onShiftClick: (shiftId: string) => void
  onMarkAbsent: (employeeId: string) => void
}

function pos(start: number, duration: number): CSSProperties {
  const left = ((Math.max(start, DAY_START) - DAY_START) / SPAN) * 100
  const width = (Math.min(duration, DAY_END - start) / SPAN) * 100
  return { '--left': `${left}%`, '--width': `${width}%` } as CSSProperties
}

export function ScheduleBoard({ data, date, isPast, highlight, highlightEmployees, onShiftClick, onMarkAbsent }: Props) {
  const dayShifts = data.shifts.filter((s) => s.date === date).sort((a, b) => a.start - b.start)
  const open = dayShifts.filter((s) => s.employeeId === null)

  return (
    <>
      <div className="panel-head">
        <h2 id="board-title">
          Päivän vuorot – {weekdayLong(date)} {formatDayMonth(date)}
        </h2>
        <span className="muted">
          {dayShifts.length} vuoroa · {data.sites.length} kohdetta
        </span>
      </div>
      <div className="legend" aria-hidden="true">
        <span className="lg lg-planned">suunniteltu</span>
        <span className="lg lg-done">valmis</span>
        <span className="lg lg-open">avoin</span>
        <span className="lg lg-error">ristiriita</span>
      </div>

      <div className="board" role="list" aria-label="Vuorot työntekijöittäin">
        <div className="board-axis" aria-hidden="true">
          <span className="row-head-spacer" />
          <div className="axis-lane">
            {TICKS.map((h) => (
              <span key={h} className="tick" style={{ '--left': `${((h * 60 - DAY_START) / SPAN) * 100}%` } as CSSProperties}>
                {h}
              </span>
            ))}
          </div>
        </div>

        {open.length > 0 && (
          <div className="row row-open" role="listitem" aria-label="Avoimet vuorot">
            <div className="row-head">
              <strong>Avoimet vuorot</strong>
              <span className="muted small">{open.length} ilman tekijää</span>
            </div>
            <div className="lane">
              {open.map((s) => (
                <ShiftBlock key={s.id} data={data} shift={s} highlighted={highlight.includes(s.id)} onClick={onShiftClick} />
              ))}
            </div>
          </div>
        )}

        {data.employees.map((e) => (
          <EmployeeRow
            key={e.id}
            data={data}
            employee={e}
            shifts={dayShifts.filter((s) => s.employeeId === e.id)}
            date={date}
            isPast={isPast}
            highlight={highlight}
            highlighted={highlightEmployees.includes(e.id)}
            onShiftClick={onShiftClick}
            onMarkAbsent={onMarkAbsent}
          />
        ))}
      </div>
    </>
  )
}

interface RowProps {
  data: ScheduleData
  employee: Employee
  shifts: Shift[]
  date: string
  isPast: boolean
  highlight: string[]
  highlighted: boolean
  onShiftClick: (shiftId: string) => void
  onMarkAbsent: (employeeId: string) => void
}

function EmployeeRow({ data, employee, shifts, date, isPast, highlight, highlighted, onShiftClick, onMarkAbsent }: RowProps) {
  const hours = weeklyHours(data, employee.id)
  const ratio = Math.min(hours / employee.contractHoursWeek, 1.2)
  const over = hours > employee.contractHoursWeek + 1e-9
  const absence = data.absences.find((a) => a.employeeId === employee.id && a.date === date)

  return (
    <div className={`row${highlighted ? ' is-highlighted' : ''}${absence ? ' is-absent' : ''}`} role="listitem" aria-label={employee.name}>
      <div className="row-head">
        <div className="row-name">
          <strong>{employee.name}</strong>
          {absence && (
            <span className="badge badge-absent">
              {absence.reason === 'sairas' ? 'Sairas' : 'Poissa'}
              {absence.fromMin > 0 ? ` klo ${formatTime(absence.fromMin)} alkaen` : ' koko päivän'}
            </span>
          )}
        </div>
        <div className="row-meta small">
          <span title="Kotialue">{regionName(employee.homeRegion)}</span>
          {employee.qualifications.map((q) => (
            <span key={q} className="chip">
              {QUALIFICATION_LABELS[q]}
            </span>
          ))}
          <span className="keys" title="Avaimet ja kulkukortit">🔑 {employee.keys.join(', ')}</span>
        </div>
        <div className="hours" title="Viikon tunnit: kirjatut + kaikki viikon vuorot / sopimustunnit">
          <span className={`hours-bar${over ? ' is-over' : ''}`}>
            <span style={{ width: `${(ratio / 1.2) * 100}%` }} />
          </span>
          <span className={`small${over ? ' text-warn' : ''}`}>
            {formatHours(hours)} / {formatHours(employee.contractHoursWeek)}
          </span>
        </div>
        {!absence && (
          <button
            type="button"
            className="btn btn-small btn-absent"
            onClick={() => onMarkAbsent(employee.id)}
            disabled={isPast}
            aria-label={`Merkitse poissa: ${employee.name}`}
            title={isPast ? 'Mennyttä päivää ei voi muuttaa' : undefined}
          >
            Merkitse poissa
          </button>
        )}
      </div>
      <div className="lane">
        {shifts.length === 0 && <span className="lane-empty muted small">Ei vuoroja</span>}
        {shifts.map((s) => (
          <ShiftBlock key={s.id} data={data} shift={s} highlighted={highlight.includes(s.id)} onClick={onShiftClick} />
        ))}
      </div>
    </div>
  )
}

function ShiftBlock({
  data,
  shift,
  highlighted,
  onClick,
}: {
  data: ScheduleData
  shift: Shift
  highlighted: boolean
  onClick: (id: string) => void
}) {
  const site = getSite(data, shift.siteId)
  const issues = shift.status === 'done' ? [] : validateShift(data, shift)
  const error = hasErrors(issues)
  const warn = !error && issues.length > 0
  const kind = shift.employeeId === null ? 'open' : shift.status === 'done' ? 'done' : 'planned'
  const range = formatRange(shift.start, shift.start + shift.durationMin)
  return (
    <button
      type="button"
      className={`shift shift-${kind}${error ? ' has-error' : ''}${warn ? ' has-warning' : ''}${highlighted ? ' is-highlighted' : ''}${shift.customerNotice ? ' is-notified' : ''}`}
      style={pos(shift.start, shift.durationMin)}
      onClick={() => onClick(shift.id)}
      aria-label={`${site.name} ${range}${kind === 'done' ? ', valmis' : ''}${kind === 'open' ? ', avoin' : ''}${error ? ', ristiriita' : ''}`}
      data-testid={`shift-${shift.id}`}
    >
      <span className="shift-time">
        {kind === 'done' && '✓ '}
        {range}
      </span>
      <span className="shift-site">{site.name}</span>
      {shift.customerNotice && <span className="shift-flag">asiakkaalle ilmoitettava</span>}
    </button>
  )
}
