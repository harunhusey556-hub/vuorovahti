import { getSite, shiftRange } from './schedule'
import { rankForDraft, slotStarts } from './substitutes'
import { addDays, formatDayMonth, formatTime, isInWeek, weekdayLong } from './time'
import type { ScheduleData, Shift } from './types'

export const SUPERVISOR_NAME = 'Eeva Esimerkki'

function findAlternativeSlot(data: ScheduleData, shift: Shift) {
  const { window } = getSite(data, shift.siteId)
  for (const date of [addDays(shift.date, 1), addDays(shift.date, 2)]) {
    if (!isInWeek(date, data.weekStart)) break
    for (const start of slotStarts(window.start, window.end - shift.durationMin)) {
      const draft = { siteId: shift.siteId, employeeId: null, date, start, durationMin: shift.durationMin }
      if (rankForDraft(data, draft).candidates.length > 0) return { date, start }
    }
  }
  return null
}

const onDay = (date: string) => `${weekdayLong(date)}na ${formatDayMonth(date)}`

export function buildCustomerMessage(data: ScheduleData, shift: Shift): string {
  const site = getSite(data, shift.siteId)
  const alternative = findAlternativeSlot(data, shift)
  const proposal = alternative
    ? `Voimme tehdä siivouksen ${onDay(alternative.date)} klo ${formatTime(alternative.start)} alkaen. Sopiiko tämä teille?`
    : 'Olemme teihin yhteydessä korvaavan ajan sopimiseksi mahdollisimman pian.'
  return [
    `Hei ${site.contactName},`,
    '',
    `pahoittelemme: ${onDay(shift.date)} klo ${shiftRange(shift)} sovittu siivous kohteessa ${site.name} (${site.address}) ei valitettavasti toteudu sovitussa aikaikkunassa (${site.window.label.toLowerCase()}) henkilökunnan äkillisen poissaolon vuoksi.`,
    '',
    proposal,
    '',
    'Kiitos ymmärryksestänne.',
    '',
    'Ystävällisin terveisin',
    `${SUPERVISOR_NAME}, työnjohtaja`,
    'Siivouspalvelu Kuusilahti (kuvitteellinen)',
  ].join('\n')
}
