import { STATE_VERSION, closePastDays, createInitialState } from '../domain/seed'
import type { AppState } from '../domain/types'

export const STORAGE_KEY = 'kotova-vuorodemo/state'

function isValid(saved: unknown): saved is AppState {
  const state = saved as AppState | null
  if (state?.version !== STATE_VERSION || typeof state.nextId !== 'number') return false
  const { sites, employees, shifts, absences } = state.data
  if (![sites, employees, shifts, absences, state.log, state.undoStack].every(Array.isArray)) return false
  const known = (items: { id: string }[], id: string | null) => id === null || items.some((i) => i.id === id)
  return shifts.every((s) => known(sites, s.siteId) && known(employees, s.employeeId)) && absences.every((a) => known(employees, a.employeeId))
}

export function loadState(weekStart: string, today: string): { state: AppState; notice: string | null } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (isValid(saved)) {
      if (saved.data.weekStart === weekStart) return { state: { ...saved, data: closePastDays(saved.data, today) }, notice: null }
      return { state: createInitialState(weekStart, today), notice: 'Tallennettu tila oli toiselta viikolta, joten aloitetaan tämän viikon esimerkkidatasta.' }
    }
  } catch {
    // Rikkinäinen tai estetty tallennus: aloitetaan esimerkkidatasta.
  }
  return { state: createInitialState(weekStart, today), notice: null }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Yksityisessä selaustilassa tallennus voi olla estetty; demo toimii silti.
  }
}
