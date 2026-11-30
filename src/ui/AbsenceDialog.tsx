import { useState } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { shiftsOpenedByAbsence } from '../domain/commands'
import { getEmployee, getShift, getSite, shiftRange } from '../domain/schedule'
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
  const [wholeDay, setWholeDay] = useState(true)
  const [time, setTime] = useState('12:00')
  const fromMin = wholeDay ? 0 : parseTime(time)
  const affected = fromMin === null || !employeeId ? [] : shiftsOpenedByAbsence(data, employeeId, date, fromMin)

  const save = () => {
    if (fromMin === null || !employeeId) return
    if (dispatch({ type: 'markAbsent', employeeId, date, fromMin, reason }).ok) onClose()
  }

  return (
    <Modal
      title={employeeId ? `Merkitse poissa: ${getEmployee(data, employeeId).name}` : 'Merkitse poissa'}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={save} disabled={fromMin === null || !employeeId}>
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
        <fieldset className="radio-group">
          <legend>Milloin</legend>
          <label>
            <input type="radio" name="scope" checked={wholeDay} onChange={() => setWholeDay(true)} /> Koko päivä
          </label>
          <label>
            <input type="radio" name="scope" checked={!wholeDay} onChange={() => setWholeDay(false)} /> Alkaen klo
          </label>
          {!wholeDay && (
            <input
              type="time"
              step={300}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Poissa alkaen kellonaika"
            />
          )}
        </fieldset>
        <div className="preview" aria-live="polite">
          <h3 className="section-title">Avautuvat vuorot ({affected.length})</h3>
          {affected.length === 0 ? (
            <p className="muted small">Ei avautuvia vuoroja.</p>
          ) : (
            <ul className="small">
              {affected.map((s) => {
                const { start } = getShift(data, s.id)
                return (
                  <li key={s.id}>
                    {shiftRange(s)} {getSite(data, s.siteId).name}
                    {s.start > start && ` (${formatRange(start, s.start)} jää hänelle)`}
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
