import { weeklyHours } from './hours'
import { getSite } from './lookup'
import { rankSubstitutes } from './substitutes'
import type { ScheduleData } from './types'
import { validateShift } from './validation'

export interface OvertimeRisk {
  employeeId: string
  name: string
  hours: number
  contract: number
}

export interface DaySummary {
  /** Avoimet vuorot, joita ei ole vielä ratkaistu (asiakkaalle ilmoitetut erikseen). */
  openShiftIds: string[]
  notifiedShiftIds: string[]
  /** Vuorot, joiden asiakkaan aikaikkuna on vaarassa. */
  atRiskShiftIds: string[]
  overtime: OvertimeRisk[]
}

const RISK_CODES = new Set(['window', 'travel', 'overlap', 'absent', 'qualification', 'key'])

export function summarizeDay(data: ScheduleData, date: string): DaySummary {
  const dayShifts = data.shifts.filter((s) => s.date === date)
  const open = dayShifts.filter((s) => s.employeeId === null)
  const openShiftIds = open.filter((s) => !s.customerNotice).map((s) => s.id)
  const notifiedShiftIds = open.filter((s) => s.customerNotice).map((s) => s.id)

  const atRisk = new Set<string>()
  for (const shift of dayShifts) {
    if (shift.status === 'done') continue
    if (shift.employeeId === null) {
      // Avoin vuoro on riskissä, jos sille ei löydy suoraa sijaista ikkunan sisällä.
      if (!shift.customerNotice && rankSubstitutes(data, shift.id).candidates.length === 0) atRisk.add(shift.id)
      continue
    }
    if (validateShift(data, shift).some((i) => i.severity === 'error' && RISK_CODES.has(i.code))) {
      atRisk.add(shift.id)
    }
  }

  const overtime: OvertimeRisk[] = data.employees
    .map((e) => ({ employeeId: e.id, name: e.name, hours: weeklyHours(data, e.id), contract: e.contractHoursWeek }))
    .filter((r) => r.hours > r.contract + 1e-9)

  return {
    openShiftIds,
    notifiedShiftIds,
    atRiskShiftIds: [...atRisk].sort((a, b) => {
      const sa = dayShifts.find((s) => s.id === a)
      const sb = dayShifts.find((s) => s.id === b)
      return (sa?.start ?? 0) - (sb?.start ?? 0)
    }),
    overtime,
  }
}

export function siteNameOf(data: ScheduleData, siteId: string): string {
  return getSite(data, siteId).name
}
