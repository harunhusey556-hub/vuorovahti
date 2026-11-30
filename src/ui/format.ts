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

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
