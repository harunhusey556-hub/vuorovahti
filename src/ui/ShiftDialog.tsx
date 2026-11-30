import { useState } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { REGION_NAMES } from '../domain/regions'
import { getShift, getSite, shiftEnd, shiftRange } from '../domain/schedule'
import { formatDayMonth, formatRange, parseTime, toInputTime, weekdayLong } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { DraftCheck, EmployeeSelect, IssueList, StartTimeInput } from './fields'
import { requirementsText } from './format'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  shiftId: string
  dispatch: Dispatch
  onClose: () => void
}

export function ShiftDialog({ data, shiftId, dispatch, onClose }: Props) {
  const shift = getShift(data, shiftId)
  const present = data.employees.filter(
    (e) => !data.absences.some((a) => a.employeeId === e.id && a.date === shift.date && a.fromMin < shiftEnd(shift)),
  )
  const site = getSite(data, shift.siteId)
  const [employeeId, setEmployeeId] = useState(shift.employeeId ?? '')
  const [time, setTime] = useState(toInputTime(shift.start))
  const start = parseTime(time)
  const editable = shift.status !== 'done'
  const changed = (employeeId || null) !== shift.employeeId || start !== shift.start
  const currentIssues = editable ? validateShift(data, shift) : []
  const previewIssues = start === null ? [] : validateShift(data, { ...shift, employeeId: employeeId || null, start })
  const blocked = start === null || hasErrors(previewIssues)
  const warnings = previewIssues.length > 0 && !blocked

  const save = () => {
    if (start === null) return
    const result = dispatch({ type: 'moveShift', shiftId, employeeId: employeeId || null, date: shift.date, start, acceptWarnings: warnings })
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
          {editable && shift.employeeId && (
            <button type="button" className="btn" onClick={markDone}>
              ✓ Merkitse valmiiksi
            </button>
          )}
          {editable && (
            <button type="button" className="btn btn-primary" onClick={save} disabled={!changed || blocked}>
              {warnings ? 'Tallenna varoituksista huolimatta' : 'Tallenna siirto'}
            </button>
          )}
        </>
      }
    >
      <dl className="facts">
        <dt>Aika</dt>
        <dd>
          {weekdayLong(shift.date)} {formatDayMonth(shift.date)} klo {shiftRange(shift)}
          {!editable && <span className="badge badge-done">valmis</span>}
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
        {shift.openReason && (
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
          <EmployeeSelect employees={present} value={employeeId} onChange={setEmployeeId} />
          <StartTimeInput value={time} onChange={setTime} />
          {changed && <DraftCheck issues={previewIssues} validTime={start !== null} />}
        </fieldset>
      )}
    </Modal>
  )
}
