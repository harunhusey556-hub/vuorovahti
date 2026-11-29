import { weeklyHours } from './hours'
import { getEmployee, getSite } from './lookup'
import { formatHours, formatRange, formatTime, overlaps } from './time'
import { regionName, travelMinutes } from './travel'
import type { Absence, Issue, ScheduleData, Shift } from './types'

export const QUALIFICATION_LABELS: Record<string, string> = {
  sairaala: 'sairaalasiivous',
  lattianhoito: 'lattianhoito',
}

/**
 * Säännöt:
 *  - ESTÄVÄT (error): päällekkäisyys, puuttuva pätevyys, puuttuva avain/kulkukortti,
 *    asiakkaan aikaikkuna ylittyy, siirtymäaika ei riitä, työntekijä poissa.
 *  - VAROITTAVAT (warning): viikkotunnit ylittävät sopimustunnit.
 */
export type ShiftDraft = Pick<Shift, 'siteId' | 'employeeId' | 'date' | 'start' | 'durationMin'> & {
  id?: string
}

export interface ValidationOptions {
  /** Vuorot, joita ei huomioida (esim. siirrettävä vuoro itse tai jaettava alkuperäinen). */
  ignoreShiftIds?: readonly string[]
  /** Lisävuorot, jotka huomioidaan kuin ne olisivat jo aikataulussa (esim. jaon toinen puolisko). */
  extraShifts?: readonly ShiftDraft[]
}

/** Poissaolo koskee vuoroa, joka päättyy poissaolon alkamisen jälkeen. */
export function absenceCovers(absence: Absence, end: number): boolean {
  return end > absence.fromMin
}

export function findAbsence(
  data: ScheduleData,
  employeeId: string,
  date: string,
  end: number,
): Absence | undefined {
  return data.absences.find(
    (a) => a.employeeId === employeeId && a.date === date && absenceCovers(a, end),
  )
}

export function validateWindow(data: ScheduleData, draft: ShiftDraft): Issue[] {
  const site = getSite(data, draft.siteId)
  const end = draft.start + draft.durationMin
  if (draft.start < site.window.start || end > site.window.end) {
    return [
      {
        code: 'window',
        severity: 'error',
        message: `Asiakkaan aikaikkuna ${formatRange(site.window.start, site.window.end)} (${site.window.label.toLowerCase()}) ylittyy: vuoro ${formatRange(draft.start, end)}.`,
      },
    ]
  }
  return []
}

export function validateShift(
  data: ScheduleData,
  draft: ShiftDraft,
  options: ValidationOptions = {},
): Issue[] {
  const issues: Issue[] = [...validateWindow(data, draft)]
  if (draft.employeeId === null) return issues

  const site = getSite(data, draft.siteId)
  const employee = getEmployee(data, draft.employeeId)
  const start = draft.start
  const end = draft.start + draft.durationMin
  const ignore = new Set(options.ignoreShiftIds ?? [])
  if (draft.id) ignore.add(draft.id)

  const absence = findAbsence(data, employee.id, draft.date, end)
  if (absence) {
    issues.push({
      code: 'absent',
      severity: 'error',
      message:
        absence.fromMin === 0
          ? `${employee.name} on poissa koko päivän.`
          : `${employee.name} on poissa klo ${formatTime(absence.fromMin)} alkaen.`,
    })
  }

  for (const q of site.requiredQualifications) {
    if (!employee.qualifications.includes(q)) {
      issues.push({
        code: 'qualification',
        severity: 'error',
        message: `Puuttuva pätevyys: ${QUALIFICATION_LABELS[q] ?? q}.`,
      })
    }
  }

  if (site.accessKey && !employee.keys.includes(site.accessKey)) {
    issues.push({
      code: 'key',
      severity: 'error',
      message: `Ei avainta/kulkukorttia ${site.accessKey}.`,
    })
  }

  const others: ShiftDraft[] = [
    ...data.shifts.filter(
      (s) => s.employeeId === employee.id && s.date === draft.date && !ignore.has(s.id),
    ),
    ...(options.extraShifts ?? []).filter(
      (s) => s.employeeId === employee.id && s.date === draft.date,
    ),
  ]

  for (const other of others) {
    const otherEnd = other.start + other.durationMin
    const otherSite = getSite(data, other.siteId)
    if (overlaps(start, end, other.start, otherEnd)) {
      issues.push({
        code: 'overlap',
        severity: 'error',
        message: `Päällekkäinen vuoro: ${otherSite.name} ${formatRange(other.start, otherEnd)}.`,
      })
      continue
    }
    if (otherEnd <= start) {
      const need = travelMinutes(otherSite.region, site.region)
      const gap = start - otherEnd
      if (gap < need) {
        issues.push({
          code: 'travel',
          severity: 'error',
          message: `Siirtymäaika ei riitä: ${regionName(otherSite.region)} → ${regionName(site.region)} vie ${need} min, aikaa ${gap} min (${otherSite.name} päättyy ${formatTime(otherEnd)}).`,
        })
      }
    } else if (other.start >= end) {
      const need = travelMinutes(site.region, otherSite.region)
      const gap = other.start - end
      if (gap < need) {
        issues.push({
          code: 'travel',
          severity: 'error',
          message: `Siirtymäaika ei riitä seuraavaan: ${regionName(site.region)} → ${regionName(otherSite.region)} vie ${need} min, aikaa ${gap} min (${otherSite.name} alkaa ${formatTime(other.start)}).`,
        })
      }
    }
  }

  const extraMinutes = (options.extraShifts ?? [])
    .filter((s) => s.employeeId === employee.id)
    .reduce((sum, s) => sum + s.durationMin, 0)
  const total =
    weeklyHours(data, employee.id, { excludeShiftIds: [...ignore] }) +
    (draft.durationMin + extraMinutes) / 60
  if (total > employee.contractHoursWeek + 1e-9) {
    issues.push({
      code: 'weekly-hours',
      severity: 'warning',
      message: `Viikkotunnit ylittyvät: ${formatHours(total)} / sopimus ${formatHours(employee.contractHoursWeek)} (ylityötä ${formatHours(total - employee.contractHoursWeek)}).`,
    })
  }

  return issues
}

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((i) => i.severity === 'error')
}
