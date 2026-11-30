import { REGION_NAMES } from '../domain/regions'
import { absenceLabel, getEmployee, getSite, shiftRange, shiftsOn, weeklyHours } from '../domain/schedule'
import { formatDayMonth, formatHours, weekdayLong } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { QUALIFICATION_NAMES } from '../domain/validation'
import { capitalize } from './format'
import { Modal } from './Modal'

interface Props {
  data: ScheduleData
  employeeId: string
  date: string
  canEdit: boolean
  onMarkAbsent: () => void
  onClearAbsence: () => void
  onClose: () => void
}

// Työntekijän ikkuna: tiedot, päivän tilanne ja poissaolon merkintä tai peruminen.
export function EmployeeSheet({ data, employeeId, date, canEdit, onMarkAbsent, onClearAbsence, onClose }: Props) {
  const employee = getEmployee(data, employeeId)
  const absence = data.absences.find((a) => a.employeeId === employeeId && a.date === date)
  const shifts = shiftsOn(data, date).filter((s) => s.employeeId === employeeId)

  return (
    <Modal
      title={employee.name}
      onClose={onClose}
      footer={
        canEdit &&
        (absence ? (
          <button type="button" className="btn btn-primary" onClick={onClearAbsence}>
            Peru poissaolo
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onMarkAbsent}>
            Merkitse poissa
          </button>
        ))
      }
    >
      <dl className="facts">
        <dt>Kotialue</dt>
        <dd>{REGION_NAMES[employee.homeRegion]}</dd>
        <dt>Viikon tunnit</dt>
        <dd>
          {formatHours(weeklyHours(data, employeeId))} / sopimus {formatHours(employee.contractHoursWeek)}
          {employee.loggedHoursWeek > 0 && `, josta muuta työtä ${formatHours(employee.loggedHoursWeek)}`}
        </dd>
        <dt>Pätevyydet</dt>
        <dd>{employee.qualifications.map((q) => QUALIFICATION_NAMES[q]).join(', ') || 'ei erityispätevyyksiä'}</dd>
        <dt>Avaimet</dt>
        <dd>{employee.keys.join(', ')}</dd>
        <dt>
          {capitalize(weekdayLong(date))} {formatDayMonth(date)}
        </dt>
        <dd>
          {absence && <p className="red">{capitalize(absenceLabel(absence))}</p>}
          {shifts.length === 0
            ? !absence && 'Ei vuoroja'
            : shifts.map((s) => (
                <p key={s.id}>
                  {shiftRange(s)} {getSite(data, s.siteId).name}
                </p>
              ))}
        </dd>
      </dl>
    </Modal>
  )
}
