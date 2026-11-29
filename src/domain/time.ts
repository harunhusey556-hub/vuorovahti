import type { IsoDate, Minutes } from './types'

const WEEKDAYS_SHORT = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']
const WEEKDAYS_LONG = ['sunnuntai', 'maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai']

function parse(date: IsoDate): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
}

function format(d: Date): IsoDate {
  return d.toISOString().slice(0, 10)
}

/** Paikallinen päivämäärä (selaimen aikavyöhyke) muodossa YYYY-MM-DD. */
export function toIsoDate(d: Date): IsoDate {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = parse(date)
  d.setUTCDate(d.getUTCDate() + days)
  return format(d)
}

/** Viikon maanantai annetulle päivälle. */
export function weekStartOf(date: IsoDate): IsoDate {
  const d = parse(date)
  const dow = d.getUTCDay() // 0 = su
  const diff = dow === 0 ? -6 : 1 - dow
  return addDays(date, diff)
}

export function weekDates(weekStart: IsoDate): IsoDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

export function isInWeek(date: IsoDate, weekStart: IsoDate): boolean {
  return date >= weekStart && date <= addDays(weekStart, 6)
}

export function dayIndex(date: IsoDate): number {
  return parse(date).getUTCDay()
}

export function weekdayShort(date: IsoDate): string {
  return WEEKDAYS_SHORT[dayIndex(date)] ?? ''
}

export function weekdayLong(date: IsoDate): string {
  return WEEKDAYS_LONG[dayIndex(date)] ?? ''
}

/** "29.11." */
export function formatDayMonth(date: IsoDate): string {
  const d = parse(date)
  return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.`
}

/** 390 -> "6.30" (suomalainen kellonaikamerkintä). */
export function formatTime(min: Minutes): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h}.${String(m).padStart(2, '0')}`
}

export function formatRange(start: Minutes, end: Minutes): string {
  return `${formatTime(start)}–${formatTime(end)}`
}

/** "06:30" tai "6.30" -> 390. Palauttaa null, jos syöte ei ole kelvollinen. */
export function parseTime(text: string): Minutes | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  return h * 60 + m
}

/** 390 -> "06:30" (<input type="time"> -muoto). */
export function toInputTime(min: Minutes): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

/** Tunnit suomalaisittain: 7.5 -> "7,5 h". */
export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10
  return `${String(rounded).replace('.', ',')} h`
}

export function overlaps(aStart: Minutes, aEnd: Minutes, bStart: Minutes, bEnd: Minutes): boolean {
  return aStart < bEnd && bStart < aEnd
}
