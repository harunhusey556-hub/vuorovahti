import { useState } from 'react'
import type { Command, CommandResult } from '../domain/commands'
import { getEmployee, getSite } from '../domain/lookup'
import { formatDayMonth, formatRange, parseTime, weekdayLong } from '../domain/time'
import type { AbsenceReason, ScheduleData } from '../domain/types'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  employeeId: string
  date: string
  dispatch: (command: Command) => CommandResult
  onClose: () => void
}

export function AbsenceDialog({ data, employeeId, date, dispatch, onClose }: Props) {
  const employee = getEmployee(data, employeeId)
  const [reason, setReason] = useState<AbsenceReason>('sairas')
  const [scope, setScope] = useState<'day' | 'from'>('day')
  const [time, setTime] = useState('12:00')
  const fromMin = scope === 'day' ? 0 : parseTime(time)
  const affected =
    fromMin === null
      ? []
      : data.shifts
          .filter(
            (s) =>
              s.employeeId === employeeId && s.date === date && s.status !== 'done' && s.start + s.durationMin > fromMin,
          )
          .sort((a, b) => a.start - b.start)

  const save = () => {
    if (fromMin === null) return
    const result = dispatch({ type: 'markAbsent', employeeId, date, fromMin, reason })
    if (result.ok) onClose()
  }

  return (
    <Modal
      title={`Merkitse poissa: ${employee.name}`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={save} disabled={fromMin === null}>
          Merkitse poissa ja avaa vuorot
        </button>
      }
    >
      <p className="muted">
        {weekdayLong(date)} {formatDayMonth(date)}
      </p>
      <div className="form">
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
            <input type="radio" name="scope" checked={scope === 'day'} onChange={() => setScope('day')} /> Koko päivä
          </label>
          <label>
            <input type="radio" name="scope" checked={scope === 'from'} onChange={() => setScope('from')} /> Alkaen klo
          </label>
          {scope === 'from' && (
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
              {affected.map((s) => (
                <li key={s.id}>
                  {formatRange(s.start, s.start + s.durationMin)} {getSite(data, s.siteId).name}
                </li>
              ))}
            </ul>
          )}
          <p className="small muted">Vuorot siirtyvät avoimiksi, ja järjestelmä ehdottaa niille sijaiset kiireellisyysjärjestyksessä.</p>
        </div>
      </div>
    </Modal>
  )
}
