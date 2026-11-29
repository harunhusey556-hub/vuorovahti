import { describe, expect, it } from 'vitest'
import { getShift } from './schedule'
import { weekDates } from './time'
import { seedState, MONDAY, WEEK, shiftAt } from './testUtils'
import { hasErrors, validateShift } from './validation'

const codes = (issues: { code: string }[]) => issues.map((i) => i.code)

describe('validointi', () => {
  it('esimerkkidatassa ei ole yhtään estävää virhettä millään viikon päivällä', () => {
    const { data } = seedState()
    for (const date of weekDates(WEEK)) {
      const day = data.shifts.filter((s) => s.date === date)
      expect(day.length).toBeGreaterThanOrEqual(14)
      for (const shift of day) expect(hasErrors(validateShift(data, shift))).toBe(false)
    }
  })

  it('tunnistaa päällekkäiset vuorot estäväksi virheeksi', () => {
    const { data } = seedState()
    // Mikolla on koulu klo 15.30–17.30; uusi vuoro klo 16 menee päällekkäin.
    const issues = validateShift(data, { siteId: 's4', employeeId: 'e1', date: MONDAY, start: 16 * 60, durationMin: 120 })
    expect(codes(issues)).toContain('overlap')
    expect(hasErrors(issues)).toBe(true)
  })

  it('estää puuttuvan pätevyyden (sairaalasiivous)', () => {
    const { data } = seedState()
    // Pertillä ei ole sairaalasiivouspätevyyttä eikä hammasklinikan avainta.
    const issues = validateShift(data, { siteId: 's6', employeeId: 'e4', date: MONDAY, start: 18 * 60, durationMin: 60 })
    expect(codes(issues)).toContain('qualification')
  })

  it('estää puuttuvan avaimen/kulkukortin', () => {
    const { data } = seedState()
    // Jussilla on pätevyys, mutta ei terveysaseman kulkukorttia TA-1.
    const issues = validateShift(data, { siteId: 's1', employeeId: 'e6', date: MONDAY, start: 5 * 60 + 30, durationMin: 120 })
    expect(codes(issues)).toEqual(['key'])
  })

  it('estää asiakkaan aikaikkunan ylittymisen alusta ja lopusta', () => {
    const { data } = seedState()
    const tooEarly = validateShift(data, { siteId: 's3', employeeId: null, date: MONDAY, start: 5 * 60, durationMin: 90 })
    const tooLate = validateShift(data, { siteId: 's3', employeeId: null, date: MONDAY, start: 7 * 60, durationMin: 90 })
    const ok = validateShift(data, { siteId: 's3', employeeId: null, date: MONDAY, start: 6 * 60 + 30, durationMin: 90 })
    expect(codes(tooEarly)).toEqual(['window'])
    expect(codes(tooLate)).toEqual(['window'])
    expect(ok).toEqual([])
  })

  it('viikkotuntien ylitys on varoitus, ei estävä virhe', () => {
    const { data } = seedState()
    // Kaisa on jo 32,5 h / 32 h.
    const kaisaShift = shiftAt(data, MONDAY, 's3', 'e7')
    const issues = validateShift(data, kaisaShift)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ code: 'weekly-hours', severity: 'warning' })
    expect(hasErrors(issues)).toBe(false)
  })

  it('vaatii alueiden välisen siirtymäajan taulukon mukaan', () => {
    const { data } = seedState()
    // Mikon koulu (Mäntymäki) päättyy 17.30; Mäntymäki → Keskusta vie 20 min.
    const tight = validateShift(data, { siteId: 's6', employeeId: 'e1', date: MONDAY, start: 17 * 60 + 40, durationMin: 60 })
    const enough = validateShift(data, { siteId: 's6', employeeId: 'e1', date: MONDAY, start: 17 * 60 + 50, durationMin: 60 })
    expect(codes(tight)).toContain('travel')
    expect(tight.find((i) => i.code === 'travel')?.message).toMatch(/20 min, aikaa 10 min/)
    // Hymyhuoneen oma vuoro klo 18 on päällekkäinen, mutta siirtymäaika riittää.
    expect(codes(enough)).not.toContain('travel')
  })

  it('tarkistaa siirtymäajan myös seuraavaan vuoroon', () => {
    const { data } = seedState()
    // Mikon iltapäivä: koulu alkaa 15.30 Mäntymäellä; vuoro Keskustassa 14.30–15.20 jättää 10 min (tarve 20).
    const issues = validateShift(data, { siteId: 's8', employeeId: 'e1', date: MONDAY, start: 13 * 60 + 50, durationMin: 90 })
    expect(codes(issues)).toContain('travel')
  })

  it('poissa olevalle ei voi antaa vuoroa; "klo X alkaen" sallii aiemmat vuorot', () => {
    const { data } = seedState()
    const withAbsence = {
      ...data,
      absences: [{ id: 'ab', employeeId: 'e3', date: MONDAY, fromMin: 12 * 60, reason: 'sairas' as const }],
    }
    const morning = getShift(withAbsence, shiftAt(data, MONDAY, 's5', 'e3').id)
    const afternoon = shiftAt(data, MONDAY, 's12', 'e3')
    expect(codes(validateShift(withAbsence, morning))).not.toContain('absent')
    expect(codes(validateShift(withAbsence, afternoon))).toContain('absent')
  })

  it('avoimelle vuorolle tarkistetaan vain aikaikkuna', () => {
    const { data } = seedState()
    const issues = validateShift(data, { siteId: 's1', employeeId: null, date: MONDAY, start: 5 * 60 + 45, durationMin: 120 })
    expect(issues).toEqual([])
  })
})
