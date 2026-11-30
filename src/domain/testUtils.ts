import { applyCommand, type Command } from './commands'
import { createInitialState } from './seed'
import type { AppState, Employee, ScheduleData, Site } from './types'

export const MONDAY = '2026-11-23'
export const TUESDAY = '2026-11-24'
export const CTX = { now: '2026-11-23T06:40:00.000Z', today: MONDAY, actor: 'Testaaja' }

export const seedState = (today = MONDAY) => createInitialState(MONDAY, today)

export const run = (state: AppState, command: Command) => applyCommand(state, command, CTX)

export function mustRun(state: AppState, command: Command): AppState {
  const result = run(state, command)
  if (!result.ok) throw new Error(`Komento hylättiin: ${result.message} ${JSON.stringify(result.issues)}`)
  return result.state
}

export const mikkoSick = (date = MONDAY) =>
  mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date, fromMin: 0, reason: 'sairas' })

export function shiftAt(data: ScheduleData, date: string, siteId: string, employeeId: string | null) {
  const shift = data.shifts.find((s) => s.date === date && s.siteId === siteId && s.employeeId === employeeId)
  if (!shift) throw new Error(`Vuoroa ei löydy: ${date} ${siteId} ${employeeId}`)
  return shift
}

// A ja B ovat vapaina vain klo 8–9 ja C koko aamun varattu, joten avoimen vuoron voi vain jakaa.
export function miniData(): ScheduleData {
  const site = (id: string, start: number, end: number, durationMin: number): Site => ({
    id, name: `Kohde ${id}`, shortName: id, customer: 'Testi', contactName: 'Testi Asiakas', address: 'Testitie 1',
    region: 'keskusta', durationMin, requiredQualifications: [], accessKey: null,
    window: { start, end, label: 'Testi-ikkuna' },
  })
  const employee = (id: string, name: string): Employee => ({
    id, name, qualifications: [], homeRegion: 'keskusta', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: [],
  })
  const shift = (id: string, employeeId: string | null, start: number, durationMin = 60) => ({
    id, siteId: employeeId ? 'x2' : 'x1', employeeId, date: MONDAY, start, durationMin, status: 'planned' as const,
  })
  return {
    weekStart: MONDAY,
    sites: [site('x1', 8 * 60, 10 * 60, 120), site('x2', 6 * 60, 20 * 60, 60)],
    employees: [employee('a', 'Testi A'), employee('b', 'Testi B'), employee('c', 'Testi C')],
    shifts: [
      shift('open', null, 8 * 60, 120),
      shift('a2', 'a', 9 * 60 + 20),
      shift('b2', 'b', 9 * 60 + 15),
      shift('c2', 'c', 7 * 60 + 30),
      shift('c3', 'c', 8 * 60 + 45),
    ],
    absences: [],
  }
}
