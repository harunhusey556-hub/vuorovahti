import { isOpen } from '../domain/schedule'
import { formatDayMonth, isoWeek, plural, weekDates, weekdayShort } from '../domain/time'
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
              <small className="day-open" aria-label={plural(open, 'avoin vuoro', 'avointa vuoroa')}>
                {open}
                <span> {open === 1 ? 'avoin' : 'avointa'}</span>
              </small>
            ) : notified > 0 ? (
              <small className="amber" aria-label={plural(notified, 'asiakkaalle ilmoitettava', 'asiakkaalle ilmoitettavaa')}>
                {notified}
                <span> {notified === 1 ? 'ilmoitettava' : 'ilmoitettavaa'}</span>
              </small>
            ) : (
              <small aria-label={plural(shifts.length, 'vuoro', 'vuoroa')}>{shifts.length}</small>
            )}
          </button>
        )
      })}
    </nav>
  )
}
