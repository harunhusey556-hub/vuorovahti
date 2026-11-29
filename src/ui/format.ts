import { QUALIFICATION_LABELS } from '../domain/validation'
import type { Site } from '../domain/types'

export function requirementsText(site: Site): string {
  const parts = site.requiredQualifications.map((q) => QUALIFICATION_LABELS[q] ?? q)
  if (site.accessKey) parts.push(`avain ${site.accessKey}`)
  return parts.length > 0 ? parts.join(' · ') : 'ei erityisvaatimuksia'
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name
}
