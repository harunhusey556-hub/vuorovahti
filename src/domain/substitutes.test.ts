import { describe, expect, it } from 'vitest'
import { findRescheduleOptions, findSplitOption, rankForDraft, rankSubstitutes } from './substitutes'
import { CTX, MONDAY, WEEK, miniData, mustRun, run, seedState, shiftAt } from './testUtils'
import { applyCommand } from './commands'
import { weekDates } from './time'
import { openShiftsByUrgency } from './schedule'
import type { AppState } from './types'

function mikkoSick(date = MONDAY): AppState {
  return mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date, fromMin: 0, reason: 'sairas' })
}

describe('sijaisehdotukset', () => {
  it('järjestää sijaiset pisteiden mukaan ja perustelee valinnan', () => {
    const state = mikkoSick()
    const school = shiftAt(state.data, MONDAY, 's4', null)
    const { candidates } = rankSubstitutes(state.data, school.id)
    expect(candidates.map((c) => c.employeeName)).toEqual(['Aino Ämpärinen', 'Sanna Sankola'])
    expect(candidates[0]!.score).toBeGreaterThan(candidates[1]!.score)
    const texts = candidates[0]!.reasons.map((r) => r.text).join(' | ')
    expect(texts).toMatch(/Pätevyys ok: lattianhoito/)
    expect(texts).toMatch(/MK-4 hallussa/)
    expect(texts).toMatch(/Vapaana 15\.30–17\.30/)
    expect(texts).toMatch(/Ei ylitöitä/)
    expect(texts).toMatch(/Matka-aika/)
  })

  it('kertoo, miksi muut eivät sovi', () => {
    const state = mikkoSick()
    const school = shiftAt(state.data, MONDAY, 's4', null)
    const { excluded } = rankSubstitutes(state.data, school.id)
    const pertti = excluded.find((e) => e.employeeId === 'e4')
    expect(pertti?.blockers.map((b) => b.code)).toEqual(expect.arrayContaining(['qualification', 'key']))
    const mikko = excluded.find((e) => e.employeeId === 'e1')
    expect(mikko?.blockers.map((b) => b.code)).toContain('absent')
  })

  it('ei sopivaa sijaista: terveysaseman aamuvuorolle ei löydy ketään', () => {
    const state = mikkoSick()
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    const result = rankSubstitutes(state.data, clinic.id)
    expect(result.candidates).toEqual([])
    expect(result.excluded).toHaveLength(8)
    // Ikkuna päättyy klo 8, joten myöhemmäksi siirto tai jako ei auta.
    expect(findRescheduleOptions(state.data, clinic.id)).toEqual([])
    expect(findSplitOption(state.data, clinic.id)).toBeNull()
  })

  it('ylityötä aiheuttava sijainen saa varoituksen ja huonommat pisteet', () => {
    const { data } = seedState()
    // Porraskäytävä klo 10.30–12.00: vain Kaisa ehtii, ja hän on jo 32,5 h / 32 h.
    const draft = { siteId: 's8', employeeId: null, date: MONDAY, start: 10 * 60 + 30, durationMin: 90 }
    const [overtime] = rankForDraft(data, draft).candidates
    expect(overtime?.employeeId).toBe('e7')
    expect(overtime!.warnings.map((w) => w.code)).toEqual(['weekly-hours'])
    expect(overtime!.reasons.some((r) => !r.ok && r.text.startsWith('Ylitöitä'))).toBe(true)

    // Sama tilanne ilman aiemmin kirjattuja tunteja: ei varoitusta ja paremmat pisteet.
    const relaxed = { ...data, employees: data.employees.map((e) => (e.id === 'e7' ? { ...e, loggedHoursWeek: 0 } : e)) }
    const [normal] = rankForDraft(relaxed, draft).candidates
    expect(normal!.warnings).toEqual([])
    expect(normal!.score).toBeGreaterThan(overtime!.score)
  })

  it('jokaisena viikon päivänä Mikon sairastuessa löytyy sekä suora sijainen että vuoro ilman sijaista', () => {
    for (const date of weekDates(WEEK)) {
      const state = mikkoSick(date)
      const open = openShiftsByUrgency(state.data, date)
      const counts = open.map((s) => rankSubstitutes(state.data, s.id).candidates.length)
      expect(counts.some((c) => c > 0)).toBe(true)
      expect(counts.some((c) => c === 0)).toBe(true)
    }
  })

  it('parhaan ehdotuksen hyväksyminen ei koskaan tuota estävää virhettä', () => {
    for (const date of weekDates(WEEK)) {
      let state = mikkoSick(date)
      for (const shift of openShiftsByUrgency(state.data, date)) {
        const top = rankSubstitutes(state.data, shift.id).candidates[0]
        if (!top) continue
        const result = applyCommand(
          state,
          { type: 'assignSubstitute', shiftId: shift.id, employeeId: top.employeeId, acceptWarnings: true },
          CTX,
        )
        expect(result.ok).toBe(true)
        state = result.state
      }
    }
  })

  it('siirto myöhemmäksi: hammasklinikan vuoro onnistuu Jussille klo 18.30', () => {
    const state = mikkoSick()
    const dental = shiftAt(state.data, MONDAY, 's6', null)
    expect(rankSubstitutes(state.data, dental.id).candidates).toEqual([])
    const [option] = findRescheduleOptions(state.data, dental.id)
    expect(option).toMatchObject({ employeeName: 'Jussi Harjanne', start: 18 * 60 + 30 })
    const after = run(state, { type: 'assignSubstitute', shiftId: dental.id, employeeId: option!.employeeId, start: option!.start })
    expect(after.ok).toBe(true)
  })

  it('jako kahdelle: kumpikin tekee puolet rinnakkain, kun kukaan ei ehdi koko vuoroa', () => {
    const data = miniData()
    expect(rankSubstitutes(data, 'open').candidates).toEqual([])
    expect(findRescheduleOptions(data, 'open')).toEqual([])
    const split = findSplitOption(data, 'open')
    expect(split).not.toBeNull()
    expect(split!.mode).toBe('rinnakkain')
    expect(split!.parts.map((p) => p.employeeId).sort()).toEqual(['a', 'b'])
    expect(split!.parts.map((p) => p.durationMin)).toEqual([60, 60])
  })
})
