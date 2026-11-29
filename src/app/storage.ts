import { STATE_VERSION, closePastDays, createInitialState } from '../domain/seed'
import type { AppState } from '../domain/types'

export const STORAGE_KEY = 'kotova-vuorodemo/state'

export function loadState(weekStart: string, today: string): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as AppState | null
    if (saved?.version === STATE_VERSION && saved.data.weekStart === weekStart) {
      return { ...saved, data: closePastDays(saved.data, today) }
    }
  } catch {
    // Rikkinäinen tallennus: aloitetaan esimerkkidatasta.
  }
  return createInitialState(weekStart, today)
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Yksityisessä selaustilassa tallennus voi olla estetty; demo toimii silti.
  }
}
