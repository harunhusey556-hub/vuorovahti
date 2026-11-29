import { describe, expect, it } from 'vitest'
import { openShiftsByUrgency } from './schedule'
import { findRescheduleOptions, findSplitOption, rankForDraft, rankSubstitutes } from './substitutes'
import { weekDates } from './time'
import { MONDAY, miniData, mikkoSick, run, seedState, shiftAt } from './testUtils'

describe('sijaisehdotukset', () => {
  it('järjestää sijaiset pisteiden mukaan ja perustelee valinnan', () => {
    const { data } = mikkoSick()
    const { candidates } = rankSubstitutes(data, shiftAt(data, MONDAY, 's4', null).id)
    expect(candidates.map((c) => c.employeeName)).toEqual(['Aino Ämpärinen', 'Sanna Sankola'])
    expect(candidates[0]!.score).toBeGreaterThan(candidates[1]!.score)
    const texts = candidates[0]!.reasons.map((r) => r.text).join(' | ')
    for (const expected of [/Pätevyys ok: lattianhoito/, /MK-4 hallussa/, /Vapaana 15\.30–17\.30/, /Ei ylitöitä/, /Matka-aika/]) {
      expect(texts).toMatch(expected)
    }
  })

  it('kertoo, miksi muut eivät sovi', () => {
    const { data } = mikkoSick()
    const { excluded } = rankSubstitutes(data, shiftAt(data, MONDAY, 's4', null).id)
    const blockers = (id: string) => excluded.find((e) => e.employeeId === id)?.blockers.map((b) => b.code)
    expect(blockers('e4')).toEqual(expect.arrayContaining(['qualification', 'key']))
    expect(blockers('e1')).toContain('absent')
  })

  it('terveysaseman aamuvuorolle ei löydy sijaista, siirtoa eikä jakoa', () => {
    const { data } = mikkoSick()
    const clinic = shiftAt(data, MONDAY, 's1', null)
    const result = rankSubstitutes(data, clinic.id)
    expect(result.candidates).toEqual([])
    expect(result.excluded).toHaveLength(8)
    expect(findRescheduleOptions(data, clinic.id)).toEqual([])
    expect(findSplitOption(data, clinic.id)).toBeNull()
  })

  it('ylityötä aiheuttava sijainen saa varoituksen ja huonommat pisteet', () => {
    const { data } = seedState()
    const draft = { siteId: 's8', employeeId: null, date: MONDAY, start: 10 * 60 + 30, durationMin: 90 }
    const [overtime] = rankForDraft(data, draft).candidates
    expect(overtime?.employeeId).toBe('e7')
    expect(overtime!.warnings.map((w) => w.code)).toEqual(['weekly-hours'])
    expect(overtime!.reasons.some((r) => !r.ok && r.text.startsWith('Ylitöitä'))).toBe(true)

    const relaxed = { ...data, employees: data.employees.map((e) => (e.id === 'e7' ? { ...e, loggedHoursWeek: 0 } : e)) }
    const [normal] = rankForDraft(relaxed, draft).candidates
    expect(normal!.warnings).toEqual([])
    expect(normal!.score).toBeGreaterThan(overtime!.score)
  })

  it('demopolku toimii joka päivä: on sekä suora sijainen että vuoro ilman, ja ehdotukset menevät läpi', () => {
    for (const date of weekDates(MONDAY)) {
      let state = mikkoSick(date)
      const counts = openShiftsByUrgency(state.data, date).map((s) => rankSubstitutes(state.data, s.id).candidates.length)
      expect(counts.some((c) => c > 0)).toBe(true)
      expect(counts).toContain(0)
      for (const shift of openShiftsByUrgency(state.data, date)) {
        const top = rankSubstitutes(state.data, shift.id).candidates[0]
        if (!top) continue
        const result = run(state, { type: 'assignSubstitute', shiftId: shift.id, employeeId: top.employeeId, acceptWarnings: true })
        expect(result.ok).toBe(true)
        state = result.state
      }
    }
  })

  it('siirto myöhemmäksi: hammasklinikan vuoro Jussille klo 18.30', () => {
    const state = mikkoSick()
    const dental = shiftAt(state.data, MONDAY, 's6', null)
    expect(rankSubstitutes(state.data, dental.id).candidates).toEqual([])
    const [option] = findRescheduleOptions(state.data, dental.id)
    expect(option).toMatchObject({ employeeName: 'Jussi Harjanne', start: 18 * 60 + 30 })
    expect(run(state, { type: 'assignSubstitute', shiftId: dental.id, employeeId: option!.employeeId, start: option!.start }).ok).toBe(true)
  })

  it('jako kahdelle rinnakkain, kun kukaan ei ehdi koko vuoroa', () => {
    const data = miniData()
    expect(rankSubstitutes(data, 'open').candidates).toEqual([])
    expect(findRescheduleOptions(data, 'open')).toEqual([])
    const split = findSplitOption(data, 'open')
    expect(split?.mode).toBe('rinnakkain')
    expect(split!.parts.map((p) => p.employeeId).sort()).toEqual(['a', 'b'])
    expect(split!.parts.map((p) => p.durationMin)).toEqual([60, 60])
  })
})
