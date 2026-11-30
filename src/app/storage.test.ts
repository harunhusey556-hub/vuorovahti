import { describe, expect, it } from 'vitest'
import { MONDAY, TUESDAY, mikkoSick, seedState } from '../domain/testUtils'
import type { AppState } from '../domain/types'
import { STORAGE_KEY, loadState, saveState } from './storage'

const store = (value: unknown) => localStorage.setItem(STORAGE_KEY, typeof value === 'string' ? value : JSON.stringify(value))

describe('tallennus', () => {
  it('tyhjä, rikkinäinen tai vanhan version tallennus korvataan esimerkkidatalla', () => {
    for (const saved of [null, '{rikki', { ...mikkoSick(), version: 1 }]) {
      if (saved !== null) store(saved)
      expect(loadState(MONDAY, MONDAY)).toEqual({ state: seedState(), notice: null })
    }
  })

  it('tallennus, jossa on tuntematon viittaus, hylätään', () => {
    const state = mikkoSick()
    store({ ...state, data: { ...state.data, shifts: [...state.data.shifts, { ...state.data.shifts[0]!, siteId: 'poistettu' }] } })
    expect(loadState(MONDAY, MONDAY).state).toEqual(seedState())
  })

  it('toisen viikon tallennus vaihtuu tämän viikon dataan ja siitä kerrotaan', () => {
    store(mikkoSick())
    const { state, notice } = loadState('2026-11-30', '2026-11-30')
    expect(state.data.weekStart).toBe('2026-11-30')
    expect(state.log).toEqual([])
    expect(notice).toMatch(/toiselta viikolta/)
  })

  it('tallennettu tila palautuu, ja menneen päivän vuorot suljetaan', () => {
    const saved: AppState = mikkoSick()
    saveState(saved)
    const { state } = loadState(MONDAY, TUESDAY)
    expect(state.log).toEqual(saved.log)
    expect(state.data.shifts.filter((s) => s.date === MONDAY).every((s) => s.status === 'done')).toBe(true)
  })
})
