import { useState } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { getSite } from '../domain/schedule'
import { formatDayMonth, formatRange, parseTime, toInputTime, weekdayLong } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { DraftCheck, EmployeeSelect, StartTimeInput } from './fields'
import { requirementsText } from './format'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  date: string
  dispatch: Dispatch
  onClose: () => void
}

export function NewShiftDialog({ data, date, dispatch, onClose }: Props) {
  const [siteId, setSiteId] = useState(data.sites[0]!.id)
  const [employeeId, setEmployeeId] = useState('')
  const [time, setTime] = useState(toInputTime(data.sites[0]!.window.start))
  const site = getSite(data, siteId)
  const start = parseTime(time)
  const issues =
    start === null ? [] : validateShift(data, { siteId, employeeId: employeeId || null, date, start, durationMin: site.durationMin })
  const blocked = start === null || hasErrors(issues)
  const warnings = issues.length > 0 && !blocked

  const changeSite = (id: string) => {
    setSiteId(id)
    setTime(toInputTime(getSite(data, id).window.start))
  }

  const save = () => {
    if (start === null) return
    const result = dispatch({ type: 'createShift', siteId, employeeId: employeeId || null, date, start, acceptWarnings: warnings })
    if (result.ok) onClose()
  }

  return (
    <Modal
      title={`Uusi vuoro – ${weekdayLong(date)} ${formatDayMonth(date)}`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={save} disabled={blocked}>
          {warnings ? 'Luo varoituksista huolimatta' : 'Luo vuoro'}
        </button>
      }
    >
      <div className="form">
        <label>
          Kohde
          <select value={siteId} onChange={(e) => changeSite(e.target.value)}>
            {data.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <p className="small muted">
          Kesto {site.durationMin} min · ikkuna {formatRange(site.window.start, site.window.end)} ({site.window.label}) ·{' '}
          {requirementsText(site)}
        </p>
        <EmployeeSelect employees={data.employees} value={employeeId} onChange={setEmployeeId} />
        <StartTimeInput value={time} onChange={setTime} />
        <DraftCheck issues={issues} validTime={start !== null} />
      </div>
    </Modal>
  )
}
