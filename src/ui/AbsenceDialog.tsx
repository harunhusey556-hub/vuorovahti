import { useState } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { shiftsOpenedByAbsence } from '../domain/commands'
import { getEmployee, getShift, getSite, shiftEnd, shiftRange } from '../domain/schedule'
import { formatDayMonth, formatRange, parseTime, weekdayLong } from '../domain/time'
import type { AbsenceReason, ScheduleData } from '../domain/types'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  employeeId: string | null
  date: string
  dispatch: Dispatch
  onClose: () => void
}

export function AbsenceDialog({ data, employeeId: initialId, date, dispatch, onClose }: Props) {
  const [employeeId, setEmployeeId] = useState(initialId ?? '')
  const present = data.employees.filter((e) => !data.absences.some((a) => a.employeeId === e.id && a.date === date))
  const [reason, setReason] = useState<AbsenceReason>('sairas')
  const [note, setNote] = useState('')
  const [scope, setScope] = useState<'day' | 'from' | 'range'>('day')
  const [from, setFrom] = useState('12:00')
  const [to, setTo] = useState('14:00')
  const fromMin = scope === 'day' ? 0 : parseTime(from)
  const toMin = scope === 'range' ? parseTime(to) : undefined
  const invalidRange = fromMin !== null && toMin !== undefined && (toMin === null || toMin <= fromMin)
  const valid = fromMin !== null && !invalidRange && !!employeeId
  const span = valid ? { fromMin, ...(toMin != null && { toMin }) } : null
  const affected = span ? shiftsOpenedByAbsence(data, employeeId, date, span) : []

  const save = () => {
    if (!span) return
    if (dispatch({ type: 'markAbsent', employeeId, date, ...span, reason, note }).ok) onClose()
  }

  return (
    <Modal
      title={employeeId ? `Merkitse poissa: ${getEmployee(data, employeeId).name}` : 'Merkitse poissa'}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={save} disabled={!valid}>
          Merkitse poissa ja avaa vuorot
        </button>
      }
    >
      <p className="muted">
        {weekdayLong(date)} {formatDayMonth(date)}
      </p>
      <div className="form">
        {initialId === null && (
          <label>
            Työntekijä
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Valitse…</option>
              {present.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <fieldset className="radio-group">
          <legend>Syy</legend>
          <label>
            <input type="radio" name="reason" checked={reason === 'sairas'} onChange={() => setReason('sairas')} /> Sairas
          </label>
          <label>
            <input type="radio" name="reason" checked={reason === 'muu'} onChange={() => setReason('muu')} /> Muu poissaolo
          </label>
        </fieldset>
        {reason === 'muu' && (
          <label>
            Lisätieto (valinnainen)
            <input type="text" value={note} maxLength={60} placeholder="esim. lääkäri, koulutus" onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        <fieldset className="radio-group">
          <legend>Milloin</legend>
          <label>
            <input type="radio" name="scope" checked={scope === 'day'} onChange={() => setScope('day')} /> Koko päivä
          </label>
          <label>
            <input type="radio" name="scope" checked={scope === 'from'} onChange={() => setScope('from')} /> Alkaen klo
          </label>
          <label>
            <input type="radio" name="scope" checked={scope === 'range'} onChange={() => setScope('range')} /> Aikavälillä
          </label>
        </fieldset>
        {scope !== 'day' && (
          <div className="time-range">
            <input type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Poissa alkaen" />
            {scope === 'range' && (
              <>
                <span aria-hidden="true">–</span>
                <input type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Poissa asti" />
              </>
            )}
          </div>
        )}
        {invalidRange && <p className="red small">Loppuajan pitää olla alkuajan jälkeen.</p>}
        <div className="preview" aria-live="polite">
          <h3 className="section-title">Avautuvat vuorot ({affected.length})</h3>
          {affected.length === 0 ? (
            <p className="muted small">Ei avautuvia vuoroja.</p>
          ) : (
            <ul className="small">
              {affected.map((s) => {
                const original = getShift(data, s.id)
                const { start } = original
                const end = shiftEnd(original)
                const kept = [s.start > start && formatRange(start, s.start), shiftEnd(s) < end && formatRange(shiftEnd(s), end)].filter(Boolean)
                return (
                  <li key={s.id}>
                    {shiftRange(s)} {getSite(data, s.siteId).name}
                    {kept.length > 0 && ` (${kept.join(' ja ')} ${kept.length > 1 ? 'jäävät' : 'jää'} hänelle)`}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="small muted">Vuorot siirtyvät avoimiksi, ja järjestelmä ehdottaa niille sijaiset kiireellisyysjärjestyksessä.</p>
        </div>
      </div>
    </Modal>
  )
}
