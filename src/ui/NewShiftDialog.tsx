import { useState } from 'react'
import type { Command, CommandResult } from '../domain/commands'
import { getSite } from '../domain/lookup'
import { formatDayMonth, formatRange, parseTime, toInputTime, weekdayLong } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { IssueList } from './IssueList'
import { Modal } from './Modal'
import { requirementsText } from './format'

interface Props {
  data: ScheduleData
  date: string
  dispatch: (command: Command) => CommandResult
  onClose: () => void
}

export function NewShiftDialog({ data, date, dispatch, onClose }: Props) {
  const firstSite = data.sites[0]!
  const [siteId, setSiteId] = useState(firstSite.id)
  const [employeeId, setEmployeeId] = useState('')
  const [time, setTime] = useState(toInputTime(firstSite.window.start))
  const site = getSite(data, siteId)
  const start = parseTime(time)
  const issues =
    start === null
      ? []
      : validateShift(data, { siteId, employeeId: employeeId || null, date, start, durationMin: site.durationMin })
  const blocked = start === null || hasErrors(issues)
  const warnings = issues.length > 0 && !blocked

  const changeSite = (id: string) => {
    setSiteId(id)
    setTime(toInputTime(getSite(data, id).window.start))
  }

  const save = () => {
    if (start === null) return
    const result = dispatch({
      type: 'createShift',
      siteId,
      employeeId: employeeId || null,
      date,
      start,
      acceptWarnings: warnings,
    })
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
        <label>
          Tekijä
          <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">— avoin (ei tekijää) —</option>
            {data.employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Alkaa
          <input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <div className="preview" aria-live="polite">
          <h3 className="section-title">Tarkistus</h3>
          {start === null ? (
            <p className="text-warn">Anna kellonaika muodossa hh:mm.</p>
          ) : (
            <IssueList issues={issues} emptyText="Ei ristiriitoja." />
          )}
        </div>
      </div>
    </Modal>
  )
}
