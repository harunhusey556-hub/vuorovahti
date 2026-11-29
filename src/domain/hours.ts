import { isInWeek } from './time'
import type { ScheduleData } from './types'

/**
 * Viikkokuormitus = jo kirjatut muut tunnit + kaikki viikon vuorot (tehdyt ja suunnitellut).
 * Tätä samaa lukua käytetään validoinnissa, sijaisten pisteytyksessä ja yhteenvetopalkissa.
 */
export function weeklyHours(
  data: ScheduleData,
  employeeId: string,
  options: { excludeShiftIds?: readonly string[] } = {},
): number {
  const employee = data.employees.find((e) => e.id === employeeId)
  if (!employee) return 0
  const exclude = options.excludeShiftIds ?? []
  const shiftMinutes = data.shifts
    .filter(
      (s) =>
        s.employeeId === employeeId && isInWeek(s.date, data.weekStart) && !exclude.includes(s.id),
    )
    .reduce((sum, s) => sum + s.durationMin, 0)
  return employee.loggedHoursWeek + shiftMinutes / 60
}

/** Jo toteutuneet tunnit: kirjatut muut tunnit + valmiiksi merkityt vuorot. */
export function doneHours(data: ScheduleData, employeeId: string): number {
  const employee = data.employees.find((e) => e.id === employeeId)
  if (!employee) return 0
  const minutes = data.shifts
    .filter((s) => s.employeeId === employeeId && s.status === 'done' && isInWeek(s.date, data.weekStart))
    .reduce((sum, s) => sum + s.durationMin, 0)
  return employee.loggedHoursWeek + minutes / 60
}

export function remainingContractHours(data: ScheduleData, employeeId: string): number {
  const employee = data.employees.find((e) => e.id === employeeId)
  if (!employee) return 0
  return employee.contractHoursWeek - weeklyHours(data, employeeId)
}
