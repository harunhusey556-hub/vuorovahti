import { weeklyHours } from './hours'
import { getEmployee, getShift, getSite } from './lookup'
import { formatHours, formatRange, formatTime } from './time'
import { regionName, travelMinutes } from './travel'
import type { Issue, RegionId, ScheduleData, Shift } from './types'
import { QUALIFICATION_LABELS, hasErrors, validateShift, type ShiftDraft } from './validation'

export interface Reason {
  ok: boolean
  text: string
}

export interface Candidate {
  employeeId: string
  employeeName: string
  /** 0–100, suurempi on parempi. */
  score: number
  reasons: Reason[]
  /** Varoitukset (esim. ylityö). Estäviä virheitä ei ehdotetuilla ole. */
  warnings: Issue[]
}

export interface ExcludedCandidate {
  employeeId: string
  employeeName: string
  blockers: Issue[]
}

export interface SubstituteResult {
  candidates: Candidate[]
  excluded: ExcludedCandidate[]
}

/** Mistä työntekijä lähtee vuoroon: edellisen vuoron alueelta tai kotoa. */
function originRegion(
  data: ScheduleData,
  employeeId: string,
  draft: ShiftDraft,
  ignore: readonly string[],
): { region: RegionId; fromHome: boolean } {
  const employee = getEmployee(data, employeeId)
  const previous = data.shifts
    .filter(
      (s) =>
        s.employeeId === employeeId &&
        s.date === draft.date &&
        !ignore.includes(s.id) &&
        s.start + s.durationMin <= draft.start,
    )
    .sort((a, b) => b.start - a.start)[0]
  if (!previous) return { region: employee.homeRegion, fromHome: true }
  return { region: getSite(data, previous.siteId).region, fromHome: false }
}

/**
 * Pisteyttää yhden työntekijän annettuun vuoroluonnokseen. Palauttaa null, jos jokin estävä
 * sääntö rikkoutuu (samat validaattorit kuin käsin tehdyissä muutoksissa).
 */
export function scoreCandidate(
  data: ScheduleData,
  draft: ShiftDraft,
  employeeId: string,
  ignoreShiftIds: readonly string[] = [],
): { candidate: Candidate | null; issues: Issue[] } {
  const employee = getEmployee(data, employeeId)
  const site = getSite(data, draft.siteId)
  const assigned: ShiftDraft = { ...draft, employeeId }
  const issues = validateShift(data, assigned, { ignoreShiftIds })
  if (hasErrors(issues)) return { candidate: null, issues }

  const reasons: Reason[] = []
  let score = 70

  reasons.push({
    ok: true,
    text:
      site.requiredQualifications.length > 0
        ? `Pätevyys ok: ${site.requiredQualifications.map((q) => QUALIFICATION_LABELS[q]).join(', ')}`
        : 'Ei erityispätevyysvaatimuksia',
  })
  reasons.push({
    ok: true,
    text: site.accessKey ? `Avain/kulkukortti ${site.accessKey} hallussa` : 'Ei avainta tarvita',
  })
  reasons.push({
    ok: true,
    text: `Vapaana ${formatRange(draft.start, draft.start + draft.durationMin)}`,
  })

  const ignore = draft.id ? [...ignoreShiftIds, draft.id] : [...ignoreShiftIds]
  const hoursAfter = weeklyHours(data, employeeId, { excludeShiftIds: ignore }) + draft.durationMin / 60
  const left = employee.contractHoursWeek - hoursAfter
  if (left >= 0) {
    score += Math.min(left, 15)
    reasons.push({ ok: true, text: `Ei ylitöitä – sopimustunteja jäljellä ${formatHours(left)} tämän jälkeen` })
  } else {
    score -= 25 + Math.min(-left * 5, 20)
    reasons.push({ ok: false, text: `Ylitöitä ${formatHours(-left)} (viikko ${formatHours(hoursAfter)} / ${formatHours(employee.contractHoursWeek)})` })
  }

  const origin = originRegion(data, employeeId, draft, ignore)
  const travel = travelMinutes(origin.region, site.region)
  score -= Math.max(0, travel - 10) * 0.6
  reasons.push({
    ok: travel <= 20,
    text: origin.fromHome
      ? `Matka-aika ${travel} min kotialueelta (${regionName(origin.region)} → ${regionName(site.region)})`
      : `Matka-aika ${travel} min edellisestä kohteesta (${regionName(origin.region)} → ${regionName(site.region)})`,
  })

  if (employee.homeRegion === site.region) {
    score += 5
    reasons.push({ ok: true, text: `Kotialue sama (${regionName(site.region)})` })
  }

  const warnings = issues.filter((i) => i.severity === 'warning')
  return {
    candidate: {
      employeeId,
      employeeName: employee.name,
      score: Math.max(0, Math.min(100, Math.round(score))),
      reasons,
      warnings,
    },
    issues,
  }
}

function byScore(a: Candidate, b: Candidate): number {
  return b.score - a.score || a.employeeName.localeCompare(b.employeeName, 'fi')
}

/** Sijaisehdotukset avoimelle vuorolle parhaasta huonoimpaan + perustelut poissuljetuille. */
export function rankSubstitutes(data: ScheduleData, shiftId: string): SubstituteResult {
  const shift = getShift(data, shiftId)
  return rankForDraft(data, { ...shift, employeeId: null }, [shift.id])
}

export function rankForDraft(
  data: ScheduleData,
  draft: ShiftDraft,
  ignoreShiftIds: readonly string[] = [],
): SubstituteResult {
  const candidates: Candidate[] = []
  const excluded: ExcludedCandidate[] = []
  for (const employee of data.employees) {
    const { candidate, issues } = scoreCandidate(data, draft, employee.id, ignoreShiftIds)
    if (candidate) candidates.push(candidate)
    else
      excluded.push({
        employeeId: employee.id,
        employeeName: employee.name,
        blockers: issues.filter((i) => i.severity === 'error'),
      })
  }
  candidates.sort(byScore)
  return { candidates, excluded }
}

export const SLOT_STEP_MIN = 15

function slotStarts(from: number, to: number): number[] {
  const first = Math.ceil(from / SLOT_STEP_MIN) * SLOT_STEP_MIN
  const result: number[] = []
  for (let t = first; t <= to; t += SLOT_STEP_MIN) result.push(t)
  return result
}

export interface RescheduleOption {
  employeeId: string
  employeeName: string
  start: number
  score: number
  reasons: Reason[]
  warnings: Issue[]
}

/**
 * Vaihtoehto 1: siirrä vuoro myöhemmäksi asiakkaan aikaikkunan sisällä.
 * Palauttaa kunkin työntekijän aikaisimman mahdollisen aloitusajan, parhaat ensin.
 */
export function findRescheduleOptions(data: ScheduleData, shiftId: string, limit = 3): RescheduleOption[] {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const latestStart = site.window.end - shift.durationMin
  const starts = slotStarts(Math.max(shift.start + 1, site.window.start), latestStart)
  const options: RescheduleOption[] = []
  for (const employee of data.employees) {
    for (const start of starts) {
      const { candidate } = scoreCandidate(data, { ...shift, start, employeeId: null }, employee.id, [shift.id])
      if (candidate) {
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
  }
  return options.sort((a, b) => b.score - a.score || a.start - b.start).slice(0, limit)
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

function halves(duration: number): [number, number] {
  const first = Math.round(duration / 2 / 5) * 5
  return [first, duration - first]
}

/**
 * Vaihtoehto 2: jaa vuoro kahdelle tekijälle – joko rinnakkain samaan aikaan tai peräkkäin.
 * Etsii aikaisimman toimivan aloitusajan aikaikkunan sisältä (alkuperäisestä alkaen).
 */
export function findSplitOption(data: ScheduleData, shiftId: string): SplitOption | null {
  const shift = getShift(data, shiftId)
  const site = getSite(data, shift.siteId)
  const [d1, d2] = halves(shift.durationMin)
  const ignore = [shift.id]
  const firstStart = Math.max(site.window.start, shift.start)

  const best = (start: number, duration: number): Candidate[] =>
    rankForDraft(data, { siteId: shift.siteId, employeeId: null, date: shift.date, start, durationMin: duration }, ignore)
      .candidates

  for (const start of slotStarts(firstStart, site.window.end - Math.max(d1, d2))) {
    // Rinnakkain: molemmat aloittavat samaan aikaan, kohde valmis puolessa ajassa.
    const parallelA = best(start, d1)
    const parallelB = best(start, d2)
    const pair = pickPair(parallelA, parallelB)
    if (pair) {
      return {
        mode: 'rinnakkain',
        parts: [
          { employeeId: pair[0].employeeId, employeeName: pair[0].employeeName, start, durationMin: d1 },
          { employeeId: pair[1].employeeId, employeeName: pair[1].employeeName, start, durationMin: d2 },
        ],
        score: Math.round((pair[0].score + pair[1].score) / 2),
        warnings: [...pair[0].warnings, ...pair[1].warnings],
      }
    }
    // Peräkkäin: ensimmäinen tekee alkuosan, toinen jatkaa.
    if (start + shift.durationMin <= site.window.end) {
      const seqA = best(start, d1)
      const seqB = best(start + d1, d2)
      const seqPair = pickPair(seqA, seqB)
      if (seqPair) {
        return {
          mode: 'peräkkäin',
          parts: [
            { employeeId: seqPair[0].employeeId, employeeName: seqPair[0].employeeName, start, durationMin: d1 },
            { employeeId: seqPair[1].employeeId, employeeName: seqPair[1].employeeName, start: start + d1, durationMin: d2 },
          ],
          score: Math.round((seqPair[0].score + seqPair[1].score) / 2),
          warnings: [...seqPair[0].warnings, ...seqPair[1].warnings],
        }
      }
    }
  }
  return null
}

function pickPair(a: Candidate[], b: Candidate[]): [Candidate, Candidate] | null {
  let bestPair: [Candidate, Candidate] | null = null
  for (const x of a) {
    for (const y of b) {
      if (x.employeeId === y.employeeId) continue
      if (!bestPair || x.score + y.score > bestPair[0].score + bestPair[1].score) bestPair = [x, y]
    }
  }
  return bestPair
}

/** Kaikki estävät/ varoittavat ongelmat olemassa olevalle vuorolle. */
export function shiftIssues(data: ScheduleData, shift: Shift): Issue[] {
  return validateShift(data, shift)
}
