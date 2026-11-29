import { STATE_VERSION, closePastDays, createInitialState } from '../domain/seed'
import type { AppState } from '../domain/types'

export const STORAGE_KEY = 'kotova-vuorodemo/state'

/**
 * Lataa tilan selaimen localStoragesta. Jos tallennus puuttuu, on vanhaa versiota tai eri viikolta
 * (demo avataan myöhemmin), luodaan tuore esimerkkidata kuluvalle viikolle.
 */
export function loadState(weekStart: string, today: string): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if (parsed.version === STATE_VERSION && parsed.data?.weekStart === weekStart) {
        return { ...parsed, data: closePastDays(parsed.data, today) }
      }
    }
  } catch {
    // Rikkinäinen tai estetty tallennus → aloitetaan alusta.
  }
  return createInitialState(weekStart, today)
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Yksityinen selaustila tms. – demo toimii silti, tila ei vain säily.
  }
}
