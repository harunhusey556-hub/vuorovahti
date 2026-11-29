import { REGION_NAMES, travelMinutes } from './regions'
import { getEmployee, getShift, getSite, shiftEnd, shiftRange, weeklyHours } from './schedule'
import { formatHours, formatTime } from './time'
import type { Issue, ScheduleData } from './types'
import { QUALIFICATION_NAMES, hasErrors, validateShift, type ShiftDraft } from './validation'

export interface Reason {
  ok: boolean
  text: string
}

export interface Candidate {
  employeeId: string
  employeeName: string
  score: number
  reasons: Reason[]
  warnings: Issue[]
}

export interface SplitPart {
  employeeId: string
  employeeName: string
  start: number
  durationMin: number
}

export interface SplitOption {
  mode: 'rinnakkain' | 'peräkkäin'
  parts: [SplitPart, SplitPart]
  score: number
  warnings: Issue[]
}

const SLOT_STEP_MIN = 15

export function slotStarts(from: number, to: number): number[] {
  const starts: number[] = []
  for (let t = Math.ceil(from / SLOT_STEP_MIN) * SLOT_STEP_MIN; t <= to; t += SLOT_STEP_MIN) starts.push(t)
  return starts
}

function scoreCandidate(data: ScheduleData, draft: ShiftDraft, employeeId: string, ignoreShiftIds: readonly string[]) {
  const employee = getEmployee(data, employeeId)
  const site = getSite(data, draft.siteId)
  const issues = validateShift(data, { ...draft, employeeId }, { ignoreShiftIds })
  if (hasErrors(issues)) return { candidate: null, issues }

  const ignore = draft.id ? [...ignoreShiftIds, draft.id] : ignoreShiftIds
  const reasons: Reason[] = [
    {
      ok: true,
      text:
        site.requiredQualifications.length > 0
          ? `Pätevyys ok: ${site.requiredQualifications.map((q) => QUALIFICATION_NAMES[q]).join(', ')}`
          : 'Ei erityispätevyysvaatimuksia',
    },
    { ok: true, text: site.accessKey ? `Avain/kulkukortti ${site.accessKey} hallussa` : 'Ei avainta tarvita' },
    { ok: true, text: `Vapaana ${shiftRange(draft)}` },
  ]
  let score = 70

  const hoursAfter = weeklyHours(data, employeeId, ignore) + draft.durationMin / 60
  const left = employee.contractHoursWeek - hoursAfter
  if (left >= 0) {
    score += Math.min(left, 15)
    reasons.push({ ok: true, text: `Ei ylitöitä – sopimustunteja jäljellä ${formatHours(left)} tämän jälkeen` })
  } else {
    score -= 25 + Math.min(-left * 5, 20)
    reasons.push({
      ok: false,
      text: `Ylitöitä ${formatHours(-left)} (viikko ${formatHours(hoursAfter)} / ${formatHours(employee.contractHoursWeek)})`,
    })
  }

  const previous = data.shifts
    .filter((s) => s.employeeId === employeeId && s.date === draft.date && !ignore.includes(s.id) && shiftEnd(s) <= draft.start)
    .sort((a, b) => b.start - a.start)[0]
  const origin = previous ? getSite(data, previous.siteId).region : employee.homeRegion
  const travel = travelMinutes(origin, site.region)
  score -= Math.max(0, travel - 10) * 0.6
  reasons.push({
    ok: travel <= 20,
    text: `Matka-aika ${travel} min ${previous ? 'edellisestä kohteesta' : 'kotialueelta'} (${REGION_NAMES[origin]} → ${REGION_NAMES[site.region]})`,
  })

  if (employee.homeRegion === site.region) {
    score += 5
    reasons.push({ ok: true, text: `Kotialue sama (${REGION_NAMES[site.region]})` })
  }

  const candidate: Candidate = {
    employeeId,
    employeeName: employee.name,
    score: Math.max(0, Math.min(100, Math.round(score))),
    reasons,
    warnings: issues.filter((i) => i.severity === 'warning'),
  }
  return { candidate, issues }
}

export function rankForDraft(data: ScheduleData, draft: ShiftDraft, ignoreShiftIds: readonly string[] = []) {
  const candidates: Candidate[] = []
  const excluded: { employeeId: string; employeeName: string; blockers: Issue[] }[] = []
  for (const employee of data.employees) {
    const { candidate, issues } = scoreCandidate(data, draft, employee.id, ignoreShiftIds)
    if (candidate) candidates.push(candidate)
    else excluded.push({ employeeId: employee.id, employeeName: employee.name, blockers: issues.filter((i) => i.severity === 'error') })
  }
  candidates.sort((a, b) => b.score - a.score || a.employeeName.localeCompare(b.employeeName, 'fi'))
  return { candidates, excluded }
}

export function rankSubstitutes(data: ScheduleData, shiftId: string) {
  const shift = getShift(data, shiftId)
  return rankForDraft(data, { ...shift, employeeId: null }, [shift.id])
}

export function findRescheduleOptions(data: ScheduleData, shiftId: string) {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const starts = slotStarts(Math.max(shift.start + 1, site.window.start), site.window.end - shift.durationMin)
  const options = []
  for (const employee of data.employees) {
    for (const start of starts) {
      const { candidate } = scoreCandidate(data, { ...shift, start, employeeId: null }, employee.id, [shift.id])
      if (!candidate) continue
      const delay = start - shift.start
      options.push({
        employeeId: employee.id,
        employeeName: employee.name,
        start,
        score: Math.max(0, Math.round(candidate.score - delay / 15)),
        reasons: [
          { ok: true, text: `Alkaa klo ${formatTime(start)} (${delay} min myöhemmin), ikkuna päättyy ${formatTime(site.window.end)}` },
          ...candidate.reasons,
        ],
        warnings: candidate.warnings,
      })
      break
    }
  }
  return options.sort((a, b) => b.score - a.score || a.start - b.start).slice(0, 3)
}

function bestPair(a: Candidate[], b: Candidate[]): [Candidate, Candidate] | null {
  let best: [Candidate, Candidate] | null = null
  for (const x of a) {
    for (const y of b) {
      if (x.employeeId !== y.employeeId && (!best || x.score + y.score > best[0].score + best[1].score)) best = [x, y]
    }
  }
  return best
}

// Aikaisin toimiva aloitus; samalla aloitusajalla rinnakkainen jako ennen peräkkäistä.
export function findSplitOption(data: ScheduleData, shiftId: string): SplitOption | null {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const first = Math.round(shift.durationMin / 2 / 5) * 5
  const durations = [first, shift.durationMin - first] as const

  const candidatesAt = (start: number, durationMin: number) =>
    rankForDraft(data, { siteId: shift.siteId, employeeId: null, date: shift.date, start, durationMin }, [shift.id]).candidates

  const trySplit = (mode: SplitOption['mode'], starts: [number, number]): SplitOption | null => {
    const pair = bestPair(candidatesAt(starts[0], durations[0]), candidatesAt(starts[1], durations[1]))
    if (!pair) return null
    const part = (c: Candidate, i: 0 | 1): SplitPart => ({
      employeeId: c.employeeId,
      employeeName: c.employeeName,
      start: starts[i],
      durationMin: durations[i],
    })
    return {
      mode,
      parts: [part(pair[0], 0), part(pair[1], 1)],
      score: Math.round((pair[0].score + pair[1].score) / 2),
      warnings: [...pair[0].warnings, ...pair[1].warnings],
    }
  }

  for (const start of slotStarts(Math.max(site.window.start, shift.start), site.window.end - Math.max(...durations))) {
    const option =
      trySplit('rinnakkain', [start, start]) ??
      (start + shift.durationMin <= site.window.end ? trySplit('peräkkäin', [start, start + durations[0]]) : null)
    if (option) return option
  }
  return null
}
