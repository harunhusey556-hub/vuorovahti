import { describe, expect, it } from 'vitest'
import { applyCommand, type Command } from './commands'
import { buildCustomerMessage } from './customerMessage'
import { getShift, openShiftsByUrgency, shiftEnd } from './schedule'
import { closePastDays } from './seed'
import { summarizeDay } from './summary'
import { findSplitOption } from './substitutes'
import { CTX, MONDAY, TUESDAY, miniData, mikkoSick, mustRun, run, seedState, shiftAt } from './testUtils'
import type { AppState } from './types'
import { validateShift } from './validation'

const siteIds = (state: AppState) => openShiftsByUrgency(state.data, MONDAY).map((s) => s.siteId)

describe('poissaolo', () => {
  it('koko päivän sairastuminen avaa kaikki päivän vuorot ja kirjaa lokiin', () => {
    const state = mikkoSick()
    const open = openShiftsByUrgency(state.data, MONDAY)
    expect(open).toHaveLength(3)
    expect(open.every((s) => s.openReason === 'Mikko Moppinen sairas koko päivän' && s.openedFrom === 'e1')).toBe(true)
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
    const atRisk = (ids: string[]) => ids.map((id) => getShift(state.data, id).siteId)
    expect(summary.openShiftIds).toHaveLength(3)
    // Hammasklinikan vuoro ratkeaa siirrolla, joten vain terveysasema on riskissä.
    expect(atRisk(summary.atRiskShiftIds)).toEqual(['s1'])
    expect(atRisk(summarizeDay(state.data, MONDAY, 19 * 60 + 5).atRiskShiftIds)).toEqual(['s1', 's4', 's6'])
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
    const state: AppState = { ...seedState(), data: miniData() }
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
    expect(run(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e4', date: MONDAY, start: dental.start }).ok).toBe(false)
    const later = mustRun(state, { type: 'moveShift', shiftId: dental.id, employeeId: 'e1', date: MONDAY, start: 18 * 60 + 30 })
    expect(getShift(later.data, dental.id).start).toBe(18 * 60 + 30)
    expect(later.log.at(-1)?.message).toMatch(/klo 18\.00 → 18\.30/)
  })

  it('vahvistettu poikkeus ohittaa avaimen ja pätevyyden, mutta ei päällekkäisyyttä eikä poissaoloa', () => {
    const state = seedState()
    const dental = shiftAt(state.data, MONDAY, 's6', 'e1')
    const toPertti = { type: 'moveShift' as const, shiftId: dental.id, employeeId: 'e4', date: MONDAY, start: dental.start }
    expect(run(state, toPertti).ok).toBe(false)
    const forced = mustRun(state, { ...toPertti, override: true })
    expect(getShift(forced.data, dental.id).employeeId).toBe('e4')
    expect(forced.log.at(-1)?.message).toMatch(/Mikko Moppinen → Pertti Pyyhkönen \(vahvistettu poikkeus: puuttuva pätevyys, ei avainta\)$/)

    // Aino siivoaa päiväkodissa klo 18: samaa ihmistä ei voi lähettää kahteen paikkaan.
    const overlap = run(state, { ...toPertti, employeeId: 'e5', override: true })
    expect(overlap.ok).toBe(false)
    expect(overlap.message).toMatch(/Päällekkäinen vuoro/)

    const sick = mikkoSick()
    const office = shiftAt(sick.data, MONDAY, 's3', 'e4')
    const toSick = run(sick, { type: 'moveShift', shiftId: office.id, employeeId: 'e1', date: MONDAY, start: office.start, override: true })
    expect(toSick.ok).toBe(false)
    expect(toSick.message).toMatch(/Mikko Moppinen sairas/)

    const openDental = shiftAt(sick.data, MONDAY, 's6', null)
    const substitute = mustRun(sick, { type: 'assignSubstitute', shiftId: openDental.id, employeeId: 'e4', override: true })
    expect(substitute.log.at(-1)?.message).toMatch(/\(vahvistettu poikkeus: puuttuva pätevyys, ei avainta\)$/)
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

describe('osittainen poissaolo ja sen peruminen', () => {
  const jussiFromNoon = () => mustRun(seedState(), { type: 'markAbsent', employeeId: 'e6', date: MONDAY, fromMin: 12 * 60, reason: 'sairas' })

  it('kesken vuoron alkava poissaolo katkaisee vuoron: alkuosa jää, loppuosa avautuu', () => {
    const state = jussiFromNoon()
    const head = shiftAt(state.data, MONDAY, 's2', 'e6')
    const tail = shiftAt(state.data, MONDAY, 's2', null)
    expect([head.start, shiftEnd(head)]).toEqual([11 * 60, 12 * 60])
    expect(tail).toMatchObject({ start: 12 * 60, durationMin: 30, openedFrom: 'e6', splitFrom: head.id })
    expect(validateShift(state.data, head).map((i) => i.code)).not.toContain('absent')
    expect(state.log.at(-1)?.message).toMatch(/Jussi Harjanne sairas klo 12\.00 alkaen .* 3 vuoroa avautui/)
  })

  it('peruminen palauttaa avoimet vuorot ja yhdistää katkaistun vuoron', () => {
    const state = mustRun(jussiFromNoon(), { type: 'clearAbsence', employeeId: 'e6', date: MONDAY })
    expect(state.data).toEqual(seedState().data)
    expect(state.log.at(-1)?.message).toMatch(/^Poissaolo peruttu: Jussi Harjanne .* 3 vuoroa palautettiin/)
    expect(mustRun(state, { type: 'undo' }).data).toEqual(jussiFromNoon().data)
  })

  it('aikaväli kesken vuoron avaa vain keskiosan, ja peruminen yhdistää osat takaisin', () => {
    const absent = mustRun(seedState(), {
      type: 'markAbsent',
      employeeId: 'e6',
      date: MONDAY,
      fromMin: 11 * 60 + 30,
      toMin: 12 * 60,
      reason: 'muu',
      note: ' lääkäri ',
    })
    const kept = absent.data.shifts.filter((s) => s.date === MONDAY && s.siteId === 's2' && s.employeeId === 'e6')
    expect(kept.map((s) => [s.start, shiftEnd(s)])).toEqual([
      [11 * 60, 11 * 60 + 30],
      [12 * 60, 12 * 60 + 30],
    ])
    expect(shiftAt(absent.data, MONDAY, 's2', null)).toMatchObject({ start: 11 * 60 + 30, durationMin: 30, openedFrom: 'e6' })
    expect(siteIds(absent)).toEqual(['s2'])
    expect(absent.log.at(-1)?.message).toMatch(/Jussi Harjanne poissa \(lääkäri\) klo 11\.30–12\.00 .* 1 vuoro avautui/)
    expect(mustRun(absent, { type: 'clearAbsence', employeeId: 'e6', date: MONDAY }).data).toEqual(seedState().data)
  })

  it('aikavälin loppu ei saa edeltää alkua', () => {
    const result = run(seedState(), { type: 'markAbsent', employeeId: 'e6', date: MONDAY, fromMin: 12 * 60, toMin: 12 * 60, reason: 'sairas' })
    expect(result.ok).toBe(false)
  })

  it('peruminen ei vie sijaiselle jo annettua vuoroa', () => {
    let state = mikkoSick()
    const school = shiftAt(state.data, MONDAY, 's4', null)
    state = mustRun(state, { type: 'assignSubstitute', shiftId: school.id, employeeId: 'e5' })
    state = mustRun(state, { type: 'clearAbsence', employeeId: 'e1', date: MONDAY })
    expect(getShift(state.data, school.id).employeeId).toBe('e5')
    expect(openShiftsByUrgency(state.data, MONDAY)).toEqual([])
    expect(run(state, { type: 'clearAbsence', employeeId: 'e1', date: MONDAY }).ok).toBe(false)
  })

  it('uusi merkintä korvaa aiemman eikä jätä vanhaa syytä avoimiin vuoroihin', () => {
    const state = mustRun(jussiFromNoon(), { type: 'markAbsent', employeeId: 'e6', date: MONDAY, fromMin: 0, reason: 'sairas' })
    const open = openShiftsByUrgency(state.data, MONDAY)
    expect(open.map((s) => s.siteId).sort()).toEqual(['s2', 's7', 's8', 's8'])
    expect(open.every((s) => s.openReason === 'Jussi Harjanne sairas koko päivän')).toBe(true)
    expect(state.data.absences).toHaveLength(1)
  })

  it('alle puolen tunnin loppuosaa ei ehdoteta jaettavaksi', () => {
    const state = mustRun(seedState(), { type: 'markAbsent', employeeId: 'e6', date: MONDAY, fromMin: 12 * 60 + 25, reason: 'muu' })
    expect(findSplitOption(state.data, shiftAt(state.data, MONDAY, 's2', null).id)).toBeNull()
  })
})

describe('reunatapaukset', () => {
  it('id:t eivät toistu kumoamisen jälkeen', () => {
    const command = { type: 'createShift' as const, siteId: 's8', employeeId: null, date: MONDAY, start: 10 * 60 }
    const first = mustRun(seedState(), command)
    const again = mustRun(mustRun(first, { type: 'undo' }), command)
    const created = (state: AppState) => state.data.shifts.at(-1)!.id
    expect(created(again)).not.toBe(created(first))
    expect(new Set(again.log.map((l) => l.id)).size).toBe(again.log.length)
  })

  it('kumoamishistoria rajoitetaan 50 muutokseen', () => {
    let state = seedState()
    for (let i = 0; i < 55; i++) state = mustRun(state, { type: 'createShift', siteId: 's8', employeeId: null, date: MONDAY, start: 8 * 60 })
    expect(state.undoStack).toHaveLength(50)
  })

  it('vuoron voi siirtää toiselle päivälle, mutta ei menneeseen eikä valmista', () => {
    const state = seedState(TUESDAY)
    const school = shiftAt(state.data, TUESDAY, 's4', 'e1')
    const move = { type: 'moveShift' as const, shiftId: school.id, employeeId: 'e1', date: '2026-11-28', start: 15 * 60 + 30 }
    const moved = mustRun(state, move)
    expect(getShift(moved.data, school.id).date).toBe('2026-11-28')
    expect(moved.log.at(-1)?.message).toMatch(/ti 24\.11\. → la 28\.11\./)
    expect(moved.undoStack.at(-1)?.date).toBe(TUESDAY)
    const onTuesday = (command: Command) => applyCommand(state, command, { ...CTX, today: TUESDAY })
    expect(onTuesday({ ...move, date: MONDAY })).toMatchObject({ ok: false, message: 'Vuoroa ei voi siirtää menneelle päivälle.' })
    const done = shiftAt(state.data, MONDAY, 's4', 'e1')
    expect(onTuesday({ ...move, shiftId: done.id })).toMatchObject({ ok: false, message: 'Valmiiksi merkittyä vuoroa ei voi siirtää.' })
  })

  it('tulevaa vuoroa ei voi merkitä valmiiksi', () => {
    const state = seedState()
    const result = run(state, { type: 'markDone', shiftId: shiftAt(state.data, TUESDAY, 's1', 'e1').id })
    expect(result).toMatchObject({ ok: false, message: 'Tulevaa vuoroa ei voi merkitä valmiiksi.' })
  })

  it('asiakasilmoitusta ei kirjata kahdesti', () => {
    let state = mikkoSick()
    const clinic = shiftAt(state.data, MONDAY, 's1', null)
    state = mustRun(state, { type: 'markCustomerNotice', shiftId: clinic.id, message: 'x' })
    expect(run(state, { type: 'markCustomerNotice', shiftId: clinic.id, message: 'x' }).ok).toBe(false)
  })

  it('jaon osa ei saa rikkoa aikaikkunaa eikä siirtymäaikaa', () => {
    const state: AppState = { ...seedState(), data: miniData() }
    const parts = (aStart: number, bStart: number) =>
      [{ employeeId: 'a', start: aStart, durationMin: 60 }, { employeeId: 'b', start: bStart, durationMin: 60 }] as const
    const outside = run(state, { type: 'splitShift', shiftId: 'open', parts: [...parts(9 * 60 + 30, 8 * 60)] })
    expect(outside.ok).toBe(false)
    if (!outside.ok) expect(outside.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['window', 'overlap']))
    const tooTight = run(state, { type: 'splitShift', shiftId: 'open', parts: [...parts(8 * 60, 8 * 60 + 10)] })
    if (!tooTight.ok) expect(tooTight.issues.map((i) => i.code)).toContain('travel')
    expect(tooTight.ok).toBe(false)
  })

  it('menneen päivän avoin vuoro suljetaan hoitamattomana', () => {
    const { data } = mikkoSick()
    const closed = closePastDays(data, TUESDAY)
    expect(openShiftsByUrgency(closed, MONDAY)).toEqual([])
    expect(shiftAt(closed, MONDAY, 's1', null)).toMatchObject({ status: 'done', openReason: 'Jäi hoitamatta' })
  })
})
