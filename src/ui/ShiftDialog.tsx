import { useState } from 'react'
import type { Command, CommandResult } from '../domain/commands'
import { getShift, getSite } from '../domain/lookup'
import { formatDayMonth, formatRange, parseTime, toInputTime, weekdayLong } from '../domain/time'
import { regionName } from '../domain/travel'
import type { ScheduleData } from '../domain/types'
import { hasErrors, validateShift } from '../domain/validation'
import { IssueList } from './IssueList'
import { Modal } from './Modal'
import { requirementsText } from './format'

interface Props {
  data: ScheduleData
  shiftId: string
  dispatch: (command: Command) => CommandResult
  onClose: () => void
}

export function ShiftDialog({ data, shiftId, dispatch, onClose }: Props) {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const [employeeId, setEmployeeId] = useState<string>(shift.employeeId ?? '')
  const [time, setTime] = useState(toInputTime(shift.start))
  const start = parseTime(time)
  const editable = shift.status !== 'done'
  const changed = (employeeId || null) !== shift.employeeId || start !== shift.start
  const currentIssues = shift.status === 'done' ? [] : validateShift(data, shift)
  const previewIssues =
    start === null ? [] : validateShift(data, { ...shift, employeeId: employeeId || null, start })
  const blocked = start === null || hasErrors(previewIssues)
  const warnings = previewIssues.length > 0 && !blocked

  const save = () => {
    if (start === null) return
    const result = dispatch({ type: 'moveShift', shiftId, employeeId: employeeId || null, start, acceptWarnings: warnings })
    if (result.ok) onClose()
  }

  const done = () => {
    if (dispatch({ type: 'markDone', shiftId }).ok) onClose()
  }

  return (
    <Modal
      title={site.name}
      onClose={onClose}
      footer={
        <>
          {editable && shift.employeeId && (
            <button type="button" className="btn" onClick={done}>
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
          {weekdayLong(shift.date)} {formatDayMonth(shift.date)} klo {formatRange(shift.start, shift.start + shift.durationMin)}
          {shift.status === 'done' && <span className="badge badge-done">valmis</span>}
        </dd>
        <dt>Osoite</dt>
        <dd>
          {site.address}, {regionName(site.region)}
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
          {changed && (
            <div className="preview" aria-live="polite">
              <h3 className="section-title">Tarkistus</h3>
              {start === null ? (
                <p className="text-warn">Anna kellonaika muodossa hh:mm.</p>
              ) : (
                <IssueList issues={previewIssues} emptyText="Ei ristiriitoja." />
              )}
            </div>
          )}
        </fieldset>
      )}
    </Modal>
  )
}
