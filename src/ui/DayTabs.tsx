import { formatDayMonth, weekDates, weekdayShort } from '../domain/time'
import type { ScheduleData } from '../domain/types'

interface Props {
  weekStart: string
  today: string
  selected: string
  onSelect: (date: string) => void
  data: ScheduleData
}

export function DayTabs({ weekStart, today, selected, onSelect, data }: Props) {
  return (
    <nav className="daytabs" aria-label="Viikon päivät">
      {weekDates(weekStart).map((date) => {
        const open = data.shifts.filter((s) => s.date === date && s.employeeId === null && !s.customerNotice).length
        return (
          <button
            key={date}
            type="button"
            className={`daytab${date === selected ? ' is-selected' : ''}${date < today ? ' is-past' : ''}`}
            aria-current={date === selected ? 'date' : undefined}
            onClick={() => onSelect(date)}
          >
            <span className="daytab-wd">{weekdayShort(date)}</span>
            <span className="daytab-date">{formatDayMonth(date)}</span>
            {date === today && <span className="daytab-today">tänään</span>}
            {open > 0 && (
              <span className="daytab-badge" aria-label={`${open} avointa vuoroa`}>
                {open}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}
