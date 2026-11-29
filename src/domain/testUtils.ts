import { applyCommand, type Command, type CommandResult } from './commands'
import { createInitialState } from './seed'
import type { AppState, Employee, ScheduleData, Site } from './types'

/** Testien viikko: ma 23.11.2026 – su 29.11.2026. "Tänään" = maanantai, jolloin kaikki vuorot ovat suunniteltuja. */
export const WEEK = '2026-11-23'
export const MONDAY = '2026-11-23'
export const CTX = { now: '2026-11-23T06:40:00.000Z', actor: 'Testaaja' }

export function seedState(today = MONDAY): AppState {
  return createInitialState(WEEK, today)
}

export function run(state: AppState, command: Command): CommandResult {
  return applyCommand(state, command, CTX)
}

export function mustRun(state: AppState, command: Command): AppState {
  const result = run(state, command)
  if (!result.ok) throw new Error(`Komento hylättiin: ${result.message} ${JSON.stringify(result.issues)}`)
  return result.state
}

export function shiftAt(data: ScheduleData, date: string, siteId: string, employeeId: string | null) {
  const shift = data.shifts.find((s) => s.date === date && s.siteId === siteId && s.employeeId === employeeId)
  if (!shift) throw new Error(`Vuoroa ei löydy: ${date} ${siteId} ${employeeId}`)
  return shift
}

/** Pieni käsin rakennettu aineisto rajatapauksiin. */
export function miniData(): ScheduleData {
  const site = (id: string, start: number, end: number, duration: number): Site => ({
    id, name: `Kohde ${id}`, customer: 'Testi', contactName: 'Testi Asiakas', address: 'Testitie 1',
    region: 'keskusta', durationMin: duration, requiredQualifications: [], accessKey: null,
    window: { start, end, label: 'Testi-ikkuna' },
  })
  const employee = (id: string, name: string): Employee => ({
    id, name, qualifications: [], homeRegion: 'keskusta', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: [],
  })
  return {
    weekStart: WEEK,
    sites: [site('x1', 8 * 60, 10 * 60, 120), site('x2', 6 * 60, 20 * 60, 60)],
    employees: [employee('a', 'Testi A'), employee('b', 'Testi B'), employee('c', 'Testi C')],
    shifts: [
      { id: 'open', siteId: 'x1', employeeId: null, date: MONDAY, start: 8 * 60, durationMin: 120, status: 'planned' },
      // A ja B ovat vapaina vain klo 8–9; C on varattu koko aamun.
      { id: 'a2', siteId: 'x2', employeeId: 'a', date: MONDAY, start: 9 * 60 + 20, durationMin: 60, status: 'planned' },
      { id: 'b2', siteId: 'x2', employeeId: 'b', date: MONDAY, start: 9 * 60 + 15, durationMin: 60, status: 'planned' },
      { id: 'c2', siteId: 'x2', employeeId: 'c', date: MONDAY, start: 7 * 60 + 30, durationMin: 60, status: 'planned' },
      { id: 'c3', siteId: 'x2', employeeId: 'c', date: MONDAY, start: 8 * 60 + 45, durationMin: 60, status: 'planned' },
    ],
    absences: [],
  }
}
