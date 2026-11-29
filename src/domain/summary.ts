import { exceedsContract, shiftsOn, weeklyHours } from './schedule'
import { rankSubstitutes } from './substitutes'
import type { ScheduleData } from './types'
import { hasErrors, validateShift } from './validation'

export type DaySummary = ReturnType<typeof summarizeDay>

export function summarizeDay(data: ScheduleData, date: string) {
  const dayShifts = shiftsOn(data, date)
  const open = dayShifts.filter((s) => s.employeeId === null)
  const atRiskShiftIds = dayShifts
    .filter((s) => {
      if (s.status === 'done') return false
      if (s.employeeId !== null) return hasErrors(validateShift(data, s))
      return !s.customerNotice && rankSubstitutes(data, s.id).candidates.length === 0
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
