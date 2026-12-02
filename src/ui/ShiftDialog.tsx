import { useState } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { REGION_NAMES } from '../domain/regions'
import { absenceCovers, getShift, getSite, shiftEnd, shiftRange } from '../domain/schedule'
import { formatDayMonth, formatRange, parseTime, toInputTime, weekDates, weekdayLong, weekdayShort } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { canOverride, hasErrors, validateShift } from '../domain/validation'
import { DraftCheck, EmployeeSelect, IssueList, StartTimeInput } from './fields'
import { requirementsText } from './format'
import { Icon } from './Icon'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  shiftId: string
  today: string
  dispatch: Dispatch
  onClose: () => void
}

export function ShiftDialog({ data, shiftId, today, dispatch, onClose }: Props) {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const [employeeId, setEmployeeId] = useState(shift.employeeId ?? '')
  const [date, setDate] = useState(shift.date)
  const [time, setTime] = useState(toInputTime(shift.start))
  const start = parseTime(time)
  const present = data.employees.filter(
    (e) => e.id === shift.employeeId || !data.absences.some((a) => a.employeeId === e.id && a.date === date && absenceCovers(a, shift.start, shiftEnd(shift))),
  )
  const editable = shift.status !== 'done'
  const draft = { ...shift, employeeId: employeeId || null, date, start: start ?? shift.start }
  const changed = draft.employeeId !== shift.employeeId || date !== shift.date || start !== shift.start
  const currentIssues = editable ? validateShift(data, shift) : []
  const previewIssues = start === null ? [] : validateShift(data, draft)
  // Ohitettavasta säännöstä (esim. avain puuttuu) voi poiketa: syy näkyy alla, ja painike kertoo, että siirretään silti.
  const override = canOverride(previewIssues)
  const blocked = start === null || (hasErrors(previewIssues) && !override)
  const warnings = previewIssues.length > 0 && !blocked

  const save = () => {
    if (start === null) return
    const result = dispatch({ type: 'moveShift', shiftId, employeeId: draft.employeeId, date, start, acceptWarnings: warnings, override })
    if (result.ok) onClose()
  }

  const markDone = () => {
    if (dispatch({ type: 'markDone', shiftId }).ok) onClose()
  }

  return (
    <Modal
      title={site.name}
      onClose={onClose}
      footer={
        <>
          {editable && shift.employeeId && shift.date <= today && (
            <button type="button" className="btn" onClick={markDone}>
              <Icon name="check" />
              Merkitse valmiiksi
            </button>
          )}
          {editable && (
            <button type="button" className="btn btn-primary" onClick={save} disabled={!changed || blocked}>
              {override ? 'Siirrä silti' : warnings ? 'Tallenna varoituksista huolimatta' : 'Tallenna siirto'}
            </button>
          )}
        </>
      }
    >
      <dl className="facts">
        <dt>Aika</dt>
        <dd>
          {weekdayLong(shift.date)} {formatDayMonth(shift.date)} klo {shiftRange(shift)}
          {!editable && <span className="badge">{shift.employeeId ? 'valmis' : shift.openReason}</span>}
        </dd>
        <dt>Osoite</dt>
        <dd>
          {site.address}, {REGION_NAMES[site.region]}
        </dd>
        <dt>Asiakas</dt>
        <dd>
          {site.customer} (yhteyshenkilö {site.contactName})
        </dd>
        <dt>Aikaikkuna</dt>
        <dd>
          {formatRange(site.window.start, site.window.end)} – {site.window.label}
        </dd>
        <dt>Vaatimukset</dt>
        <dd>{requirementsText(site)}</dd>
        {editable && shift.openReason && (
          <>
            <dt>Avoin, koska</dt>
            <dd>{shift.openReason}</dd>
          </>
        )}
      </dl>

      {currentIssues.length > 0 && (
        <>
          <h3 className="section-title">Nykyiset huomiot</h3>
          <IssueList issues={currentIssues} />
        </>
      )}

      {editable && (
        <fieldset className="form">
          <legend>Siirrä vuoro</legend>
          <label>
            Päivä
            <select value={date} onChange={(e) => setDate(e.target.value)}>
              {weekDates(data.weekStart)
                .filter((d) => d >= today || d === shift.date)
                .map((d) => (
                  <option key={d} value={d}>
                    {weekdayShort(d)} {formatDayMonth(d)}
                  </option>
                ))}
            </select>
          </label>
          <EmployeeSelect employees={present} value={employeeId} onChange={setEmployeeId} />
          <StartTimeInput value={time} onChange={setTime} />
          {changed && <DraftCheck issues={previewIssues} validTime={start !== null} />}
        </fieldset>
      )}
    </Modal>
  )
}
