import { describe, expect, it } from 'vitest'
import { buildCustomerMessage } from './customerMessage'
import { closePastDays } from './seed'
import { getShift } from './schedule'
import { summarizeDay } from './summary'
import { findSplitOption } from './substitutes'
import { MONDAY, miniData, mustRun, run, seedState, shiftAt } from './testUtils'
import { openShiftsByUrgency } from './schedule'
import type { AppState } from './types'

describe('poissaolo', () => {
  it('koko päivän sairastuminen avaa kaikki päivän vuorot ja kirjaa lokiin', () => {
    const state = seedState()
    const result = run(state, { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(openShiftsByUrgency(result.state.data, MONDAY)).toHaveLength(3)
    const open = openShiftsByUrgency(result.state.data, MONDAY)
    expect(open.every((s) => s.openReason === 'Mikko Moppinen sairas')).toBe(true)
    expect(result.state.log.at(-1)).toMatchObject({ actor: 'Testaaja', at: '2026-11-23T06:40:00.000Z' })
    expect(result.state.log.at(-1)?.message).toMatch(/Mikko Moppinen sairas .* 3 vuoroa avautui/)
  })

  it('"klo X alkaen" avaa vain vuorot, jotka päättyvät sen jälkeen', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 12 * 60, reason: 'muu' })
    const open = openShiftsByUrgency(state.data, MONDAY)
    expect(open.map((s) => s.siteId).sort()).toEqual(['s4', 's6'])
    expect(shiftAt(state.data, MONDAY, 's1', 'e1').status).toBe('planned')
  })

  it('valmiiksi merkittyjä vuoroja ei avata uudelleen', () => {
    const state = mustRun(seedState('2026-11-24'), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    expect(openShiftsByUrgency(state.data, MONDAY)).toEqual([])
  })
})

describe('kiireellisyys', () => {
  it('avoimet vuorot järjestetään lähimmän aikaikkunan mukaan', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    // Terveysasema: aloitettava viimeistään 6.00; hammasklinikka 19.00; koulu 19.00 (alkaa aiemmin).
    expect(openShiftsByUrgency(state.data, MONDAY).map((s) => s.siteId)).toEqual(['s1', 's4', 's6'])
  })

  it('asiakkaalle ilmoitetut siirtyvät listan loppuun ja pois avoimista', () => {
    let state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    state = mustRun(state, { type: 'markCustomerNotice', shiftId: clinic.id, message: buildCustomerMessage(state.data, clinic) })
    expect(openShiftsByUrgency(state.data, MONDAY).map((s) => s.siteId)).toEqual(['s4', 's6', 's1'])
    const summary = summarizeDay(state.data, MONDAY)
    expect(summary.openShiftIds).toHaveLength(2)
    expect(summary.notifiedShiftIds).toEqual([clinic.id])
  })
})

describe('sijaisen hyväksyminen ja kumoa', () => {
  function sick(): AppState {
    return mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
  }

  it('hyväksytty sijainen saa vuoron ja muutos näkyy lokissa', () => {
    const state = sick()
    const school = shiftAt(state.data, MONDAY, 's4', null)
    const next = mustRun(state, { type: 'assignSubstitute', shiftId: school.id, employeeId: 'e5' })
    expect(getShift(next.data, school.id).employeeId).toBe('e5')
    expect(getShift(next.data, school.id).openReason).toBeUndefined()
    expect(next.log.at(-1)?.message).toMatch(/^Sijainen: Aino Ämpärinen → Mäntymäen koulu/)
  })

  it('kumoa palauttaa edellisen tilan ja kirjaa kumoamisen lokiin', () => {
    const state = sick()
    const school = shiftAt(state.data, MONDAY, 's4', null)
    const assigned = mustRun(state, { type: 'assignSubstitute', shiftId: school.id, employeeId: 'e5' })
    const undone = mustRun(assigned, { type: 'undo' })
    expect(undone.data).toEqual(state.data)
    expect(undone.log).toHaveLength(3)
    expect(undone.log.at(-1)?.message).toMatch(/^Kumottu: Sijainen: Aino/)
    expect(undone.undoStack).toHaveLength(1)
  })

  it('kumoa toimii useaan kertaan käänteisessä järjestyksessä', () => {
    const original = seedState()
    const s1 = sick()
    const school = shiftAt(s1.data, MONDAY, 's4', null)
    const s2 = mustRun(s1, { type: 'assignSubstitute', shiftId: school.id, employeeId: 'e5' })
    const back1 = mustRun(s2, { type: 'undo' })
    const back2 = mustRun(back1, { type: 'undo' })
    expect(back1.data).toEqual(s1.data)
    expect(back2.data).toEqual(original.data)
    expect(run(back2, { type: 'undo' })).toMatchObject({ ok: false, message: 'Ei kumottavia muutoksia.' })
  })

  it('estävä virhe hylkää sijaisen eikä muuta tilaa', () => {
    const state = sick()
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    const result = run(state, { type: 'assignSubstitute', shiftId: clinic.id, employeeId: 'e6' })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.needsConfirmation).toBe(false)
    expect(result.issues.map((i) => i.code)).toContain('key')
    expect(result.state).toBe(state)
  })
})

describe('normaali työnkulku', () => {
  it('uusi vuoro: varoitus vaatii vahvistuksen, vahvistettuna tallentuu', () => {
    const state = seedState()
    // Kaisa on jo yli sopimustuntien → varoitus.
    const cmd = { type: 'createShift' as const, siteId: 's8', employeeId: 'e7', date: MONDAY, start: 10 * 60 + 30 }
    const first = run(state, cmd)
    expect(first).toMatchObject({ ok: false, needsConfirmation: true })
    const confirmed = run(state, { ...cmd, acceptWarnings: true })
    expect(confirmed.ok).toBe(true)
    expect(confirmed.state.data.shifts).toHaveLength(state.data.shifts.length + 1)
    expect(confirmed.state.log.at(-1)?.message).toMatch(/^Uusi vuoro: As Oy Kuusenkerkkä/)
  })

  it('uusi päällekkäinen vuoro estetään', () => {
    const result = run(seedState(), { type: 'createShift', siteId: 's6', employeeId: 'e1', date: MONDAY, start: 16 * 60 })
    expect(result.ok).toBe(false)
  })

  it('siirto toiselle tekijälle tarkistaa avaimet', () => {
    const state = seedState()
    const dental = shiftAt(state.data, MONDAY, 's6', 'e1')
    const toPertti = run(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e4', start: dental.start })
    expect(toPertti.ok).toBe(false)
    const later = mustRun(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e1', start: 18 * 60 + 30 })
    expect(getShift(later.data, dental.id).start).toBe(18 * 60 + 30)
    expect(later.log.at(-1)?.message).toMatch(/klo 18\.00 → 18\.30/)
  })

  it('vuoron merkitseminen valmiiksi; avointa vuoroa ei voi merkitä', () => {
    let state = seedState()
    const clinic = shiftAt(state.data, MONDAY, 's1', 'e1')
    state = mustRun(state, { type: 'markDone', shiftId: clinic.id })
    expect(getShift(state.data, clinic.id).status).toBe('done')
    state = mustRun(state, { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const open = shiftAt(state.data, MONDAY, 's4', null)
    expect(run(state, { type: 'markDone', shiftId: open.id }).ok).toBe(false)
  })
})

describe('poikkeuksen varavaihtoehdot', () => {
  it('jako kahdelle korvaa avoimen vuoron kahdella osalla ja on kumottavissa', () => {
    const state: AppState = { version: 1, data: miniData(), log: [], undoStack: [] }
    const option = findSplitOption(state.data, 'open')!
    const split = mustRun(state, {
      type: 'splitShift',
      shiftId: 'open',
      parts: [option.parts[0], option.parts[1]],
    })
    expect(split.data.shifts.find((s) => s.id === 'open')).toBeUndefined()
    const parts = split.data.shifts.filter((s) => s.splitFrom === 'open')
    expect(parts).toHaveLength(2)
    expect(parts.reduce((sum, p) => sum + p.durationMin, 0)).toBe(120)
    expect(mustRun(split, { type: 'undo' }).data).toEqual(state.data)
  })

  it('demopolku: Jussin sairastuessa porraskäytävän vuoron voi jakaa Kaisalle ja Pertille', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e6', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const stairs = shiftAt(state.data, MONDAY, 's8', null)
    expect(stairs.start).toBe(8 * 60)
    const option = findSplitOption(state.data, stairs.id)
    expect(option?.mode).toBe('peräkkäin')
    expect(option?.parts.map((p) => p.employeeName)).toEqual(['Kaisa Kiiltola', 'Pertti Pyyhkönen'])
    const split = mustRun(state, {
      type: 'splitShift',
      shiftId: stairs.id,
      parts: [option!.parts[0], option!.parts[1]],
      acceptWarnings: option!.warnings.length > 0,
    })
    expect(split.data.shifts.filter((s) => s.splitFrom === stairs.id)).toHaveLength(2)
    expect(split.log.at(-1)?.message).toMatch(/^Jaettu kahdelle: As Oy Kuusenkerkkä/)
  })

  it('menneiden päivien suunnitellut vuorot merkitään tehdyiksi, kun tila avataan myöhemmin', () => {
    const { data } = seedState()
    const later = closePastDays(data, '2026-11-25')
    const statusOn = (date: string) => new Set(later.shifts.filter((s) => s.date === date).map((s) => s.status))
    expect(statusOn('2026-11-24')).toEqual(new Set(['done']))
    expect(statusOn('2026-11-25')).toEqual(new Set(['planned']))
    expect(closePastDays(later, '2026-11-25')).toBe(later)
  })

  it('asiakasviesti sisältää yhteyshenkilön, kohteen ja ajan', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    const message = buildCustomerMessage(state.data, clinic)
    expect(message).toMatch(/^Hei Hanna Hoitola,/)
    expect(message).toContain('Terveysasema Kuusikko (Lääkärinpolku 3)')
    expect(message).toContain('maanantaina 23.11. klo 5.45–7.45')
    // Seuraava päivä: Liisa ei ehdi, mutta vaihtoehtoista aikaa haetaan tiistaille.
    expect(message).toMatch(/Voimme tehdä siivouksen|Olemme teihin yhteydessä/)
  })

  it('yhteenveto: avoimet, riskissä olevat aikaikkunat ja ylityöriskit', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e1', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const summary = summarizeDay(state.data, MONDAY)
    expect(summary.openShiftIds).toHaveLength(3)
    expect(summary.atRiskShiftIds.map((id) => getShift(state.data, id).siteId)).toEqual(['s1', 's6'])
    expect(summary.overtime.map((o) => o.name)).toEqual(['Kaisa Kiiltola'])
  })
})
