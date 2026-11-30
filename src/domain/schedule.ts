import { formatRange, formatTime, isInWeek } from './time'
import type { Absence, Employee, ScheduleData, Shift } from './types'

function find<T extends { id: string }>(items: T[], id: string, what: string): T {
  const item = items.find((i) => i.id === id)
  if (!item) throw new Error(`Tuntematon ${what}: ${id}`)
  return item
}

export const getSite = (data: ScheduleData, id: string) => find(data.sites, id, 'kohde')
export const getEmployee = (data: ScheduleData, id: string) => find(data.employees, id, 'työntekijä')
export const getShift = (data: ScheduleData, id: string) => find(data.shifts, id, 'vuoro')

export function shiftEnd(shift: Pick<Shift, 'start' | 'durationMin'>): number {
  return shift.start + shift.durationMin
}

export function shiftRange(shift: Pick<Shift, 'start' | 'durationMin'>): string {
  return formatRange(shift.start, shiftEnd(shift))
}

export const isOpen = (shift: Shift) => shift.employeeId === null && shift.status === 'planned'

export function absenceLabel({ reason, fromMin }: Pick<Absence, 'reason' | 'fromMin'>): string {
  return `${reason === 'sairas' ? 'sairas' : 'poissa'} ${fromMin > 0 ? `klo ${formatTime(fromMin)} alkaen` : 'koko päivän'}`
}

export function shiftsOn(data: ScheduleData, date: string): Shift[] {
  return data.shifts.filter((s) => s.date === date).sort((a, b) => a.start - b.start)
}

// Mukana myös suunnitellut vuorot, jotta ylityöriski näkyy etukäteen.
export function weeklyHours(data: ScheduleData, employeeId: string, excludeShiftIds: readonly string[] = []): number {
  const employee = data.employees.find((e) => e.id === employeeId)
  if (!employee) return 0
  const minutes = data.shifts
    .filter((s) => s.employeeId === employeeId && isInWeek(s.date, data.weekStart) && !excludeShiftIds.includes(s.id))
    .reduce((sum, s) => sum + s.durationMin, 0)
  return employee.loggedHoursWeek + minutes / 60
}

export function exceedsContract(hours: number, employee: Employee): boolean {
  return hours > employee.contractHoursWeek + 1e-9
}

export function latestStart(data: ScheduleData, shift: Shift): number {
  return getSite(data, shift.siteId).window.end - shift.durationMin
}

export function openShiftsByUrgency(data: ScheduleData, date: string): Shift[] {
  return data.shifts
    .filter((s) => s.date === date && isOpen(s))
    .sort(
      (a, b) =>
        Number(Boolean(a.customerNotice)) - Number(Boolean(b.customerNotice)) ||
        latestStart(data, a) - latestStart(data, b) ||
        a.start - b.start,
    )
}
