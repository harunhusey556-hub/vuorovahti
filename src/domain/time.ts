const WEEKDAYS_SHORT = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']
const WEEKDAYS_LONG = ['sunnuntai', 'maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai']

// Päivämäärät käsitellään UTC:nä, ettei kesäaikasiirtymä siirrä päivää.
function parse(date: string): Date {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const pad = (n: number) => String(n).padStart(2, '0')

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function addDays(date: string, days: number): string {
  const d = parse(date)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function dayIndex(date: string): number {
  return parse(date).getUTCDay()
}

export function weekStartOf(date: string): string {
  const dow = dayIndex(date)
  return addDays(date, dow === 0 ? -6 : 1 - dow)
}

export function isoWeek(date: string): number {
  const thursday = parse(addDays(date, 3 - ((dayIndex(date) + 6) % 7)))
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  return Math.floor((thursday.getTime() - jan1) / (7 * 86_400_000)) + 1
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

export function isInWeek(date: string, weekStart: string): boolean {
  return date >= weekStart && date <= addDays(weekStart, 6)
}

export function weekdayShort(date: string): string {
  return WEEKDAYS_SHORT[dayIndex(date)] ?? ''
}

export function weekdayLong(date: string): string {
  return WEEKDAYS_LONG[dayIndex(date)] ?? ''
}

export function formatDayMonth(date: string): string {
  const d = parse(date)
  return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.`
}

export function formatTime(min: number): string {
  return `${Math.floor(min / 60)}.${pad(min % 60)}`
}

export function formatRange(start: number, end: number): string {
  return `${formatTime(start)}–${formatTime(end)}`
}

export function parseTime(text: string): number | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  return h > 23 || m > 59 ? null : h * 60 + m
}

export function toInputTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function formatHours(hours: number): string {
  return `${String(Math.round(hours * 10) / 10).replace('.', ',')} h`
}
