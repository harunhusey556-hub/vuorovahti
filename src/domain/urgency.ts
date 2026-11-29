import { getSite } from './lookup'
import type { ScheduleData, Shift } from './types'

/** Viimeisin mahdollinen aloitusaika, jotta asiakkaan aikaikkuna pitää. */
export function latestStart(data: ScheduleData, shift: Shift): number {
  return getSite(data, shift.siteId).window.end - shift.durationMin
}

/**
 * Avoimet vuorot kiireellisyysjärjestyksessä: lähimpänä umpeutuva aikaikkuna ensin.
 * Asiakkaalle jo ilmoitetut vuorot listan loppuun.
 */
export function openShiftsByUrgency(data: ScheduleData, date: string): Shift[] {
  return data.shifts
    .filter((s) => s.date === date && s.employeeId === null)
    .sort(
      (a, b) =>
        Number(Boolean(a.customerNotice)) - Number(Boolean(b.customerNotice)) ||
        latestStart(data, a) - latestStart(data, b) ||
        a.start - b.start,
    )
}
