import type { Site } from '../domain/types'
import { QUALIFICATION_NAMES } from '../domain/validation'

export function requirementsText(site: Site): string {
  const parts = site.requiredQualifications.map((q) => QUALIFICATION_NAMES[q] ?? q)
  if (site.accessKey) parts.push(`avain ${site.accessKey}`)
  return parts.length > 0 ? parts.join(' · ') : 'ei erityisvaatimuksia'
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name
}

export function shortSiteName(name: string): string {
  const word = name.split(/[ ,]+/).find((w) => w.length > 3) ?? name
  return word.length > 5 ? `${word.slice(0, 4)}.` : word
}

export function isoWeek(date: string): number {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7))
  const dayOfYear = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1
  return Math.ceil(dayOfYear / 7)
}
