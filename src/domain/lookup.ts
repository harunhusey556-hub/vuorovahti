import type { Employee, ScheduleData, Shift, Site } from './types'

export function getSite(data: ScheduleData, id: string): Site {
  const site = data.sites.find((s) => s.id === id)
  if (!site) throw new Error(`Tuntematon kohde: ${id}`)
  return site
}

export function getEmployee(data: ScheduleData, id: string): Employee {
  const employee = data.employees.find((e) => e.id === id)
  if (!employee) throw new Error(`Tuntematon työntekijä: ${id}`)
  return employee
}

export function getShift(data: ScheduleData, id: string): Shift {
  const shift = data.shifts.find((s) => s.id === id)
  if (!shift) throw new Error(`Tuntematon vuoro: ${id}`)
  return shift
}

export function shiftEnd(shift: Pick<Shift, 'start' | 'durationMin'>): number {
  return shift.start + shift.durationMin
}

export function shiftsOn(data: ScheduleData, date: string): Shift[] {
  return data.shifts.filter((s) => s.date === date).sort((a, b) => a.start - b.start)
}

export function employeeShiftsOn(data: ScheduleData, employeeId: string, date: string): Shift[] {
  return shiftsOn(data, date).filter((s) => s.employeeId === employeeId)
}
