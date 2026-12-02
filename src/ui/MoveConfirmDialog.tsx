import { getEmployee, getShift, getSite } from '../domain/schedule'
import { formatDayMonth, formatRange, weekdayShort } from '../domain/time'
import type { Issue, ScheduleData } from '../domain/types'
import { IssueList } from './fields'
import { Modal } from './Modal'
import type { DragTarget } from './useShiftDrag'

interface Props {
  data: ScheduleData
  target: DragTarget
  issues: Issue[]
  onConfirm: () => void
  onClose: () => void
}

// Veto rikkoo sääntöä, josta työnjohtaja voi poiketa: kerrotaan syy ja kysytään vahvistus.
export function MoveConfirmDialog({ data, target, issues, onConfirm, onClose }: Props) {
  const shift = getShift(data, target.shiftId)
  const site = getSite(data, shift.siteId)
  return (
    <Modal
      title="Siirretäänkö silti?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Peruuta
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            Siirrä silti
          </button>
        </>
      }
    >
      <p className="confirm-what">
        <b>{site.name}</b> {weekdayShort(shift.date)} {formatDayMonth(shift.date)}{' '}
        <span style={{ whiteSpace: 'nowrap' }}>klo {formatRange(target.start, target.start + shift.durationMin)}</span> →{' '}
        <b>{getEmployee(data, target.employeeId).name}</b>
      </p>
      <IssueList issues={issues} />
      <p className="muted small">Siirto kirjataan lokiin poikkeuksena, ja vuoro näkyy ristiriitana, kunnes asia on hoidettu. Siirron voi kumota.</p>
    </Modal>
  )
}
