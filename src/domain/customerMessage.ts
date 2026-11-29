import { getSite } from './lookup'
import { rankForDraft } from './substitutes'
import { addDays, formatDayMonth, formatRange, formatTime, isInWeek, weekdayLong } from './time'
import type { ScheduleData, Shift } from './types'

export const COMPANY_NAME = 'Siivouspalvelu Kuusilahti (kuvitteellinen)'
export const SUPERVISOR_NAME = 'Eeva Esimerkki'

/** Ensimmäinen vapaa aika seuraavina päivinä (saman viikon sisällä), jos sellainen löytyy. */
export function findAlternativeSlot(
  data: ScheduleData,
  shift: Shift,
): { date: string; start: number } | null {
  const site = getSite(data, shift.siteId)
  for (let offset = 1; offset <= 2; offset++) {
    const date = addDays(shift.date, offset)
    if (!isInWeek(date, data.weekStart)) break
    for (let start = site.window.start; start + shift.durationMin <= site.window.end; start += 15) {
      const result = rankForDraft(data, { siteId: shift.siteId, employeeId: null, date, start, durationMin: shift.durationMin })
      if (result.candidates.length > 0) return { date, start }
    }
  }
  return null
}

/** Valmis viestipohja asiakkaalle. Demossa viestiä ei lähetetä mihinkään. */
export function buildCustomerMessage(data: ScheduleData, shift: Shift): string {
  const site = getSite(data, shift.siteId)
  const when = `${weekdayLong(shift.date)}na ${formatDayMonth(shift.date)}`
  const alternative = findAlternativeSlot(data, shift)
  const proposal = alternative
    ? `Voimme tehdä siivouksen ${weekdayLong(alternative.date)}na ${formatDayMonth(alternative.date)} klo ${formatTime(alternative.start)} alkaen. Sopiiko tämä teille?`
    : 'Olemme teihin yhteydessä korvaavan ajan sopimiseksi mahdollisimman pian.'
  return [
    `Hei ${site.contactName},`,
    '',
    `pahoittelemme: ${when} klo ${formatRange(shift.start, shift.start + shift.durationMin)} sovittu siivous kohteessa ${site.name} (${site.address}) ei valitettavasti toteudu sovitussa aikaikkunassa (${site.window.label.toLowerCase()}) henkilökunnan äkillisen poissaolon vuoksi.`,
    '',
    proposal,
    '',
    'Kiitos ymmärryksestänne.',
    '',
    'Ystävällisin terveisin',
    `${SUPERVISOR_NAME}, työnjohtaja`,
    COMPANY_NAME,
  ].join('\n')
}
