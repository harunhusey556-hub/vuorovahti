import { exceedsContract, isOpen, latestStart, shiftsOn, weeklyHours } from './schedule'
import { findRescheduleOptions, findSplitOption, rankSubstitutes } from './substitutes'
import type { ScheduleData, Shift } from './types'
import { hasErrors, validateShift } from './validation'

export type DaySummary = ReturnType<typeof summarizeDay>

const unsolvable = (data: ScheduleData, id: string) =>
  rankSubstitutes(data, id).candidates.length === 0 &&
  findRescheduleOptions(data, id).length === 0 &&
  findSplitOption(data, id) === null

// nowMin annetaan vain kuluvalle päivälle: silloin myös myöhästynyt avoin vuoro on riskissä.
export function isOverdue(data: ScheduleData, shift: Shift, nowMin?: number): boolean {
  return nowMin !== undefined && isOpen(shift) && latestStart(data, shift) < nowMin
}

export function summarizeDay(data: ScheduleData, date: string, nowMin?: number) {
  const dayShifts = shiftsOn(data, date)
  const open = dayShifts.filter(isOpen)
  const atRiskShiftIds = dayShifts
    .filter((s) => {
      if (s.status === 'done') return false
      if (s.employeeId !== null) return hasErrors(validateShift(data, s))
      return !s.customerNotice && (isOverdue(data, s, nowMin) || unsolvable(data, s.id))
    })
    .map((s) => s.id)
  const overtime = data.employees.flatMap((e) => {
    const hours = weeklyHours(data, e.id)
    return exceedsContract(hours, e) ? [{ employeeId: e.id, name: e.name, hours, contract: e.contractHoursWeek }] : []
  })

  return {
    openShiftIds: open.filter((s) => !s.customerNotice).map((s) => s.id),
    notifiedShiftIds: open.filter((s) => s.customerNotice).map((s) => s.id),
    atRiskShiftIds,
    overtime,
  }
}
