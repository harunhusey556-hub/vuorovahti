import { describe, expect, it } from 'vitest'
import { travelMinutes, REGION_NAMES } from './regions'
import { weekDates } from './time'
import { MONDAY, seedState, shiftAt } from './testUtils'
import type { RegionId } from './types'
import { hasErrors, validateShift, type ShiftDraft } from './validation'

const { data } = seedState()
const draft = (siteId: string, employeeId: string | null, start: number, durationMin: number): ShiftDraft => ({
  siteId, employeeId, date: MONDAY, start, durationMin,
})
const codes = (d: ShiftDraft, source = data) => validateShift(source, d).map((i) => i.code)

describe('validointi', () => {
  it('esimerkkidatassa ei ole estäviä virheitä millään viikon päivällä', () => {
    for (const date of weekDates(MONDAY)) {
      const day = data.shifts.filter((s) => s.date === date)
      expect(day.length).toBeGreaterThanOrEqual(14)
      for (const shift of day) expect(hasErrors(validateShift(data, shift))).toBe(false)
    }
  })

  it('matka-aikataulukko on symmetrinen', () => {
    const regions = Object.keys(REGION_NAMES) as RegionId[]
    for (const a of regions) for (const b of regions) expect(travelMinutes(a, b)).toBe(travelMinutes(b, a))
  })

  it('päällekkäinen vuoro on estävä virhe', () => {
    const issues = validateShift(data, draft('s4', 'e1', 16 * 60, 120))
    expect(issues.map((i) => i.code)).toContain('overlap')
    expect(hasErrors(issues)).toBe(true)
  })

  it('puuttuva pätevyys ja avain estävät', () => {
    expect(codes(draft('s6', 'e4', 18 * 60, 60))).toEqual(expect.arrayContaining(['qualification', 'key']))
    expect(codes(draft('s1', 'e6', 5 * 60 + 30, 120))).toEqual(['key'])
  })

  it('asiakkaan aikaikkuna ei saa ylittyä alusta eikä lopusta', () => {
    expect(codes(draft('s3', null, 5 * 60, 90))).toEqual(['window'])
    expect(codes(draft('s3', null, 7 * 60, 90))).toEqual(['window'])
    expect(codes(draft('s3', null, 6 * 60 + 30, 90))).toEqual([])
  })

  it('viikkotuntien ylitys on varoitus, ei estävä virhe', () => {
    const issues = validateShift(data, shiftAt(data, MONDAY, 's3', 'e7'))
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ code: 'weekly-hours', severity: 'warning' })
  })

  it('siirtymäaika tarkistetaan edellisestä ja seuraavaan vuoroon', () => {
    const tight = validateShift(data, draft('s6', 'e1', 17 * 60 + 40, 60))
    expect(tight.find((i) => i.code === 'travel')?.message).toMatch(/20 min, aikaa 10 min/)
    expect(codes(draft('s6', 'e1', 17 * 60 + 50, 60))).not.toContain('travel')
    expect(codes(draft('s8', 'e1', 13 * 60 + 50, 90))).toContain('travel')
  })

  it('poissaolo "klo X alkaen" estää vain myöhemmät vuorot', () => {
    const withAbsence = { ...data, absences: [{ id: 'ab', employeeId: 'e3', date: MONDAY, fromMin: 12 * 60, reason: 'sairas' as const }] }
    expect(codes(shiftAt(data, MONDAY, 's5', 'e3'), withAbsence)).not.toContain('absent')
    expect(codes(shiftAt(data, MONDAY, 's12', 'e3'), withAbsence)).toContain('absent')
  })

  it('avoimelle vuorolle tarkistetaan vain aikaikkuna', () => {
    expect(codes(draft('s1', null, 5 * 60 + 45, 120))).toEqual([])
  })
})
