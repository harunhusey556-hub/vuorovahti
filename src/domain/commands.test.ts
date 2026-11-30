import { describe, expect, it } from 'vitest'
import { buildCustomerMessage } from './customerMessage'
import { getShift, openShiftsByUrgency } from './schedule'
import { closePastDays } from './seed'
import { summarizeDay } from './summary'
import { findSplitOption } from './substitutes'
import { MONDAY, miniData, mikkoSick, mustRun, run, seedState, shiftAt } from './testUtils'
import type { AppState } from './types'

const siteIds = (state: AppState) => openShiftsByUrgency(state.data, MONDAY).map((s) => s.siteId)

describe('poissaolo', () => {
  it('koko päivän sairastuminen avaa kaikki päivän vuorot ja kirjaa lokiin', () => {
    const state = mikkoSick()
    const open = openShiftsByUrgency(state.data, MONDAY)
    expect(open).toHaveLength(3)
    expect(open.every((s) => s.openReason === 'Mikko Moppinen sairas' && s.openedFrom === 'e1')).toBe(true)
    expect(state.log.at(-1)).toMatchObject({ actor: 'Testaaja', at: '2026-11-23T06:40:00.000Z' })
    expect(state.log.at(-1)?.message).toMatch(/Mikko Moppinen sairas .* 3 vuoroa avautui/)
  })

  it('"klo X alkaen" avaa vain vuorot, jotka päättyvät sen jälkeen', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 12 * 60, reason: 'muu' })
    expect(siteIds(state).sort()).toEqual(['s4', 's6'])
    expect(shiftAt(state.data, MONDAY, 's1', 'e1').status).toBe('planned')
  })

  it('valmiiksi merkittyjä vuoroja ei avata uudelleen', () => {
    const state = mustRun(seedState('2026-11-24'), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    expect(openShiftsByUrgency(state.data, MONDAY)).toEqual([])
  })
})

describe('kiireellisyys ja yhteenveto', () => {
  it('avoimet vuorot järjestetään viimeisimmän aloitusajan mukaan', () => {
    expect(siteIds(mikkoSick())).toEqual(['s1', 's4', 's6'])
  })

  it('asiakkaalle ilmoitettu vuoro siirtyy listan loppuun ja pois avoimista', () => {
    let state = mikkoSick()
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    state = mustRun(state, { type: 'markCustomerNotice', shiftId: clinic.id, message: buildCustomerMessage(state.data, clinic) })
    expect(siteIds(state)).toEqual(['s4', 's6', 's1'])
    const summary = summarizeDay(state.data, MONDAY)
    expect(summary.openShiftIds).toHaveLength(2)
    expect(summary.notifiedShiftIds).toEqual([clinic.id])
  })

  it('yhteenveto: avoimet, riskissä olevat aikaikkunat ja ylityöriskit', () => {
    const state = mikkoSick()
    const summary = summarizeDay(state.data, MONDAY)
    expect(summary.openShiftIds).toHaveLength(3)
    expect(summary.atRiskShiftIds.map((id) => getShift(state.data, id).siteId)).toEqual(['s1', 's6'])
    expect(summary.overtime.map((o) => o.name)).toEqual(['Kaisa Kiiltola'])
  })

  it('asiakasviestissä on yhteyshenkilö, kohde ja aika', () => {
    const { data } = mikkoSick()
    const message = buildCustomerMessage(data, shiftAt(data, MONDAY, 's1', null))
    expect(message).toMatch(/^Hei Hanna Hoitola,/)
    expect(message).toContain('Terveysasema Kuusikko (Lääkärinpolku 3)')
    expect(message).toContain('maanantaina 23.11. klo 5.45–7.45')
  })
})

describe('sijainen ja kumoa', () => {
  it('sijainen saa vuoron, ja kumoa palauttaa tilat käänteisessä järjestyksessä', () => {
    const sick = mikkoSick()
    const school = shiftAt(sick.data, MONDAY, 's4', null)
    const assigned = mustRun(sick, { type: 'assignSubstitute', shiftId: school.id, employeeId: 'e5' })
    expect(getShift(assigned.data, school.id).employeeId).toBe('e5')
    expect(getShift(assigned.data, school.id)).not.toHaveProperty('openReason')
    expect(getShift(assigned.data, school.id)).not.toHaveProperty('openedFrom')
    expect(assigned.log.at(-1)?.message).toMatch(/^Sijainen: Aino Ämpärinen → Mäntymäen koulu/)

    const back1 = mustRun(assigned, { type: 'undo' })
    expect(back1.data).toEqual(sick.data)
    expect(back1.log.at(-1)?.message).toMatch(/^Kumottu: Sijainen: Aino/)
    expect(back1.undoStack).toHaveLength(1)

    const back2 = mustRun(back1, { type: 'undo' })
    expect(back2.data).toEqual(seedState().data)
    expect(back2.log).toHaveLength(4)
    expect(run(back2, { type: 'undo' })).toMatchObject({ ok: false, message: 'Ei kumottavia muutoksia.' })
  })

  it('estävä virhe hylkää sijaisen eikä muuta tilaa', () => {
    const state = mikkoSick()
    const result = run(state, { type: 'assignSubstitute', shiftId: shiftAt(state.data, MONDAY, 's1', null).id, employeeId: 'e6' })
    expect(result).toMatchObject({ ok: false, needsConfirmation: false })
    if (result.ok) return
    expect(result.issues.map((i) => i.code)).toContain('key')
    expect(result.state).toBe(state)
  })

  it('jako kahdelle korvaa avoimen vuoron kahdella osalla ja on kumottavissa', () => {
    const state: AppState = { version: 1, data: miniData(), log: [], undoStack: [] }
    const option = findSplitOption(state.data, 'open')!
    const split = mustRun(state, { type: 'splitShift', shiftId: 'open', parts: option.parts })
    expect(split.data.shifts.find((s) => s.id === 'open')).toBeUndefined()
    const parts = split.data.shifts.filter((s) => s.splitFrom === 'open')
    expect(parts.map((p) => p.durationMin)).toEqual([60, 60])
    expect(parts[0]).not.toHaveProperty('employeeName')
    expect(mustRun(split, { type: 'undo' }).data).toEqual(state.data)
  })
})

describe('normaali työnkulku', () => {
  it('uusi vuoro: varoitus vaatii vahvistuksen, vahvistettuna tallentuu', () => {
    const state = seedState()
    const command = { type: 'createShift' as const, siteId: 's8', employeeId: 'e7', date: MONDAY, start: 10 * 60 + 30 }
    expect(run(state, command)).toMatchObject({ ok: false, needsConfirmation: true })
    const confirmed = run(state, { ...command, acceptWarnings: true })
    expect(confirmed.state.data.shifts).toHaveLength(state.data.shifts.length + 1)
    expect(confirmed.state.log.at(-1)?.message).toMatch(/^Uusi vuoro: As Oy Kuusenkerkkä/)
  })

  it('siirto tarkistaa avaimet ja kirjaa ajan muutoksen', () => {
    const state = seedState()
    const dental = shiftAt(state.data, MONDAY, 's6', 'e1')
    expect(run(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e4', start: dental.start }).ok).toBe(false)
    const later = mustRun(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e1', start: 18 * 60 + 30 })
    expect(getShift(later.data, dental.id).start).toBe(18 * 60 + 30)
    expect(later.log.at(-1)?.message).toMatch(/klo 18\.00 → 18\.30/)
  })

  it('vuoron voi merkitä valmiiksi, avointa vuoroa ei', () => {
    let state = seedState()
    const clinic = shiftAt(state.data, MONDAY, 's1', 'e1')
    state = mustRun(state, { type: 'markDone', shiftId: clinic.id })
    expect(getShift(state.data, clinic.id).status).toBe('done')
    state = mustRun(state, { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    expect(run(state, { type: 'markDone', shiftId: shiftAt(state.data, MONDAY, 's4', null).id }).ok).toBe(false)
  })

  it('menneiden päivien suunnitellut vuorot merkitään tehdyiksi, kun tila avataan myöhemmin', () => {
    const later = closePastDays(seedState().data, '2026-11-25')
    const statusOn = (date: string) => new Set(later.shifts.filter((s) => s.date === date).map((s) => s.status))
    expect(statusOn('2026-11-24')).toEqual(new Set(['done']))
    expect(statusOn('2026-11-25')).toEqual(new Set(['planned']))
    expect(closePastDays(later, '2026-11-25')).toBe(later)
  })
})
