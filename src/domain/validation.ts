import { REGION_NAMES, travelMinutes } from './regions'
import { absenceCovers, absenceLabel, exceedsContract, getEmployee, getSite, shiftEnd, weeklyHours } from './schedule'
import { formatHours, formatRange, formatTime } from './time'
import type { Issue, ScheduleData, Shift } from './types'

export const QUALIFICATION_NAMES: Record<string, string> = {
  sairaala: 'sairaalasiivous',
  lattianhoito: 'lattianhoito',
}

export type ShiftDraft = Pick<Shift, 'siteId' | 'employeeId' | 'date' | 'start' | 'durationMin'> & { id?: string }

interface Options {
  ignoreShiftIds?: readonly string[]
  // Jaossa toinen puolisko ei ole vielä datassa, mutta se pitää huomioida.
  extraShifts?: readonly ShiftDraft[]
}

const error = (code: Issue['code'], message: string): Issue => ({ code, severity: 'error', message })

export function validateShift(data: ScheduleData, draft: ShiftDraft, options: Options = {}): Issue[] {
  const site = getSite(data, draft.siteId)
  const { start } = draft
  const end = shiftEnd(draft)
  const issues: Issue[] = []

  if (start < site.window.start || end > site.window.end) {
    issues.push(
      error(
        'window',
        `Asiakkaan aikaikkuna ${formatRange(site.window.start, site.window.end)} (${site.window.label.toLowerCase()}) ylittyy: vuoro ${formatRange(start, end)}.`,
      ),
    )
  }
  if (draft.employeeId === null) return issues

  const employee = getEmployee(data, draft.employeeId)
  const ignore = [...(options.ignoreShiftIds ?? []), ...(draft.id ? [draft.id] : [])]
  const extra = (options.extraShifts ?? []).filter((s) => s.employeeId === employee.id)

  const absence = data.absences.find((a) => a.employeeId === employee.id && a.date === draft.date && absenceCovers(a, draft.start, end))
  if (absence) issues.push(error('absent', `${employee.name} ${absenceLabel(absence)}.`))

  for (const q of site.requiredQualifications) {
    if (!employee.qualifications.includes(q)) {
      issues.push(error('qualification', `Puuttuva pätevyys: ${QUALIFICATION_NAMES[q] ?? q}.`))
    }
  }

  if (site.accessKey && !employee.keys.includes(site.accessKey)) {
    issues.push(error('key', `Ei avainta/kulkukorttia ${site.accessKey}.`))
  }

  const others = [
    ...data.shifts.filter((s) => s.employeeId === employee.id && !ignore.includes(s.id)),
    ...extra,
  ].filter((s) => s.date === draft.date)

  for (const other of others) {
    const otherSite = getSite(data, other.siteId)
    const otherEnd = shiftEnd(other)
    if (start < otherEnd && other.start < end) {
      issues.push(error('overlap', `Päällekkäinen vuoro: ${otherSite.name} ${formatRange(other.start, otherEnd)}.`))
      continue
    }
    const before = otherEnd <= start
    const [from, to] = before ? [otherSite, site] : [site, otherSite]
    const need = travelMinutes(from.region, to.region)
    const gap = before ? start - otherEnd : other.start - end
    if (gap < need) {
      const context = before ? `päättyy ${formatTime(otherEnd)}` : `alkaa ${formatTime(other.start)}`
      issues.push(
        error(
          'travel',
          `Siirtymäaika ei riitä${before ? '' : ' seuraavaan'}: ${REGION_NAMES[from.region]} → ${REGION_NAMES[to.region]} vie ${need} min, aikaa ${gap} min (${otherSite.name} ${context}).`,
        ),
      )
    }
  }

  const extraMinutes = extra.reduce((sum, s) => sum + s.durationMin, 0)
  const total = weeklyHours(data, employee.id, ignore) + (draft.durationMin + extraMinutes) / 60
  if (exceedsContract(total, employee)) {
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

// Näistä säännöistä työnjohtaja voi poiketa vahvistuksella. Päällekkäinen vuoro ja poissaolo estävät aina:
// samaa ihmistä ei voi lähettää kahteen paikkaan yhtä aikaa eikä poissaolevaa töihin.
export const OVERRIDE_LABELS: Partial<Record<Issue['code'], string>> = {
  window: 'aikaikkuna ylittyy',
  qualification: 'puuttuva pätevyys',
  key: 'ei avainta',
  travel: 'siirtymäaika ei riitä',
}

export const isOverridable = (issue: Issue): boolean => issue.severity === 'warning' || issue.code in OVERRIDE_LABELS

// Muutos rikkoo sääntöä, mutta kaikista rikkomuksista voi poiketa vahvistuksella.
export function canOverride(issues: readonly Issue[]): boolean {
  return hasErrors(issues) && issues.every(isOverridable)
}
