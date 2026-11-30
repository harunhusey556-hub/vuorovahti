import { isOpen } from '../domain/schedule'
import { formatDayMonth, isoWeek, weekDates, weekdayShort } from '../domain/time'
import type { ScheduleData } from '../domain/types'

interface Props {
  today: string
  selected: string
  onSelect: (date: string) => void
  data: ScheduleData
}

export function DayTabs({ today, selected, onSelect, data }: Props) {
  return (
    <nav className="days" aria-label="Viikon päivät">
      <p className="days-week">Viikko {isoWeek(data.weekStart)}</p>
      {weekDates(data.weekStart).map((date) => {
        const shifts = data.shifts.filter((s) => s.date === date)
        const open = shifts.filter((s) => isOpen(s) && !s.customerNotice).length
        const notified = shifts.filter((s) => isOpen(s) && s.customerNotice).length
        return (
          <button
            key={date}
            type="button"
            className={`day${date === selected ? ' is-selected' : ''}${date < today ? ' is-past' : ''}`}
            aria-current={date === selected ? 'date' : undefined}
            onClick={() => onSelect(date)}
          >
            <b>{weekdayShort(date)}</b>
            <span>{formatDayMonth(date)}</span>
            {open > 0 ? (
              <small className="day-open" aria-label={`${open} avointa vuoroa`}>
                {open}
                <span> avointa</span>
              </small>
            ) : notified > 0 ? (
              <small className="amber" aria-label={`${notified} asiakkaalle ilmoitettavaa`}>
                {notified}
                <span> ilmoitettava</span>
              </small>
            ) : (
              <small aria-label={`${shifts.length} vuoroa`}>{shifts.length}</small>
            )}
          </button>
        )
      })}
    </nav>
  )
}
