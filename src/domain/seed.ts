import { dayIndex, weekDates } from './time'
import type { AppState, Employee, ScheduleData, Shift, Site } from './types'

export const STATE_VERSION = 2

const h = (hh: number, mm = 0) => hh * 60 + mm

const SITES: Site[] = [
  {
    id: 's1', name: 'Terveysasema Kuusikko', shortName: 'Terveysasema', customer: 'Kuusilahden terveyspalvelut', contactName: 'Hanna Hoitola',
    address: 'Lääkärinpolku 3', region: 'keskusta', durationMin: 120,
    requiredQualifications: ['sairaala'], accessKey: 'TA-1',
    window: { start: h(5, 30), end: h(8), label: 'Ennen vastaanoton avautumista klo 8' },
  },
  {
    id: 's2', name: 'Hoivakoti Kaislikko', shortName: 'Hoivakoti', customer: 'Kaislikon hoivasäätiö', contactName: 'Rauni Rantanen',
    address: 'Ruovikkotie 12', region: 'rantala', durationMin: 90,
    requiredQualifications: ['sairaala'], accessKey: 'KA-2',
    window: { start: h(9), end: h(15), label: 'Päiväsaikaan klo 9–15' },
  },
  {
    id: 's3', name: 'Toimisto Lumivaara', shortName: 'Toimisto', customer: 'Lumivaara Konsultit', contactName: 'Olli Ohjelmoija',
    address: 'Pakkaskatu 7 B', region: 'keskusta', durationMin: 90,
    requiredQualifications: [], accessKey: 'LV-3',
    window: { start: h(6), end: h(8), label: 'Toimisto suljettu, valmista ennen klo 8' },
  },
  {
    id: 's4', name: 'Mäntymäen koulu, liikuntasali', shortName: 'Koulu', customer: 'Kuusilahden opetustoimi', contactName: 'Terhi Talonmies',
    address: 'Kävyntie 21', region: 'mantymaki', durationMin: 120,
    requiredQualifications: ['lattianhoito'], accessKey: 'MK-4',
    window: { start: h(15, 30), end: h(21), label: 'Koulupäivän jälkeen' },
  },
  {
    id: 's5', name: 'Kauppakeskus Pajupuisto', shortName: 'Kauppakeskus', customer: 'Pajupuiston kiinteistöt', contactName: 'Kalle Kauppinen',
    address: 'Pajukuja 1', region: 'tehdasalue', durationMin: 150,
    requiredQualifications: ['lattianhoito'], accessKey: null,
    window: { start: h(5), end: h(9), label: 'Ennen liikkeiden avautumista klo 9' },
  },
  {
    id: 's6', name: 'Hammasklinikka Hymyhuone', shortName: 'Klinikka', customer: 'Hymyhuone', contactName: 'Hilla Hammaslahti',
    address: 'Poskihampaankatu 4', region: 'keskusta', durationMin: 60,
    requiredQualifications: ['sairaala'], accessKey: 'HH-6',
    window: { start: h(17), end: h(20), label: 'Vastaanoton sulkeuduttua klo 17' },
  },
  {
    id: 's7', name: 'Tilitoimisto Numerola', shortName: 'Tilitoimisto', customer: 'Numerola', contactName: 'Timo Tilinpäätös',
    address: 'Saldokuja 9', region: 'kuusikallio', durationMin: 60,
    requiredQualifications: [], accessKey: 'NU-7',
    window: { start: h(16), end: h(19), label: 'Toimisto suljettu klo 16 jälkeen' },
  },
  {
    id: 's8', name: 'As Oy Kuusenkerkkä', shortName: 'Taloyhtiö', customer: 'As Oy Kuusenkerkkä', contactName: 'Isännöitsijä Iida Ilola',
    address: 'Kerkkätie 5', region: 'kuusikallio', durationMin: 90,
    requiredQualifications: [], accessKey: 'KK-8',
    window: { start: h(8), end: h(16), label: 'Porraskäytävät klo 8–16 (melurajoitus)' },
  },
  {
    id: 's9', name: 'Ravintola Puolukka', shortName: 'Ravintola', customer: 'Puolukan keittiö', contactName: 'Paula Paistinpannu',
    address: 'Marjarinne 2', region: 'rantala', durationMin: 90,
    requiredQualifications: [], accessKey: 'PU-9',
    window: { start: h(6), end: h(10, 30), label: 'Ennen lounasta, valmista klo 10.30' },
  },
  {
    id: 's10', name: 'Kuntosali Voimala', shortName: 'Kuntosali', customer: 'Voimala', contactName: 'Ville Venyttely',
    address: 'Punttikatu 8', region: 'tehdasalue', durationMin: 90,
    requiredQualifications: [], accessKey: 'VO-10',
    window: { start: h(10), end: h(15), label: 'Hiljainen aika klo 10–15' },
  },
  {
    id: 's11', name: 'Päiväkoti Satakieli', shortName: 'Päiväkoti', customer: 'Satakielen päiväkoti', contactName: 'Sari Satukirja',
    address: 'Laululintujenpolku 6', region: 'mantymaki', durationMin: 90,
    requiredQualifications: [], accessKey: 'SK-11',
    window: { start: h(17, 30), end: h(21), label: 'Päiväkodin sulkeuduttua klo 17.30' },
  },
  {
    id: 's12', name: 'Varastohalli Tehdaskatu', shortName: 'Varasto', customer: 'Tehdaskadun logistiikka', contactName: 'Lauri Lavanen',
    address: 'Tehdaskatu 40', region: 'tehdasalue', durationMin: 120,
    requiredQualifications: ['lattianhoito'], accessKey: null,
    window: { start: h(12), end: h(18), label: 'Iltapäivisin klo 12–18' },
  },
]

const EMPLOYEES: Employee[] = [
  { id: 'e1', name: 'Mikko Moppinen', qualifications: ['sairaala', 'lattianhoito'], homeRegion: 'keskusta', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: ['TA-1', 'LV-3', 'HH-6', 'MK-4', 'VO-10'] },
  { id: 'e2', name: 'Liisa Luuttunen', qualifications: ['sairaala'], homeRegion: 'rantala', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: ['TA-1', 'KA-2', 'PU-9'] },
  { id: 'e3', name: 'Sanna Sankola', qualifications: ['lattianhoito'], homeRegion: 'tehdasalue', contractHoursWeek: 32, loggedHoursWeek: 0, keys: ['VO-10', 'MK-4'] },
  { id: 'e4', name: 'Pertti Pyyhkönen', qualifications: [], homeRegion: 'kuusikallio', contractHoursWeek: 37.5, loggedHoursWeek: 2, keys: ['NU-7', 'KK-8', 'LV-3', 'VO-10'] },
  { id: 'e5', name: 'Aino Ämpärinen', qualifications: ['lattianhoito'], homeRegion: 'mantymaki', contractHoursWeek: 35, loggedHoursWeek: 0, keys: ['SK-11', 'MK-4'] },
  { id: 'e6', name: 'Jussi Harjanne', qualifications: ['sairaala'], homeRegion: 'keskusta', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: ['HH-6', 'KA-2', 'NU-7', 'KK-8'] },
  { id: 'e7', name: 'Kaisa Kiiltola', qualifications: [], homeRegion: 'rantala', contractHoursWeek: 32, loggedHoursWeek: 4, keys: ['PU-9', 'KA-2', 'LV-3', 'KK-8'] },
  { id: 'e8', name: 'Oskari Rätinen', qualifications: ['lattianhoito'], homeRegion: 'tehdasalue', contractHoursWeek: 37.5, loggedHoursWeek: 0, keys: ['VO-10'] },
]

type Slot = [employeeId: string, siteId: string, hour: number, minute?: number]

const WEEKDAY: Slot[] = [
  ['e1', 's1', 5, 45], ['e1', 's4', 15, 30], ['e1', 's6', 18],
  ['e2', 's9', 6], ['e2', 's2', 9], ['e2', 's2', 13],
  ['e3', 's5', 5], ['e3', 's10', 10], ['e3', 's12', 12],
  ['e4', 's3', 6, 15], ['e4', 's8', 8, 30], ['e4', 's10', 12],
  ['e5', 's5', 6], ['e5', 's12', 12], ['e5', 's11', 18],
  ['e6', 's8', 8], ['e6', 's2', 11], ['e6', 's8', 13, 30], ['e6', 's7', 17],
  ['e7', 's3', 6], ['e7', 's9', 8], ['e7', 's8', 13],
  ['e8', 's5', 5, 30], ['e8', 's10', 13], ['e8', 's12', 15],
]

const WEEKEND: Slot[] = [
  ['e1', 's1', 5, 45], ['e1', 's10', 11], ['e1', 's6', 18],
  ['e2', 's9', 6], ['e2', 's2', 9], ['e2', 's2', 13],
  ['e6', 's2', 11], ['e6', 's7', 17],
  ['e7', 's9', 8], ['e7', 's3', 6],
  ['e8', 's5', 5, 30],
  ['e4', 's8', 9], ['e4', 's10', 12, 30],
  ['e5', 's11', 18],
]

function createSeedData(weekStart: string, today: string): ScheduleData {
  const shifts = weekDates(weekStart).flatMap((date) => {
    const dow = dayIndex(date)
    return (dow === 0 || dow === 6 ? WEEKEND : WEEKDAY).map(([employeeId, siteId, hour, minute = 0], i): Shift => ({
      id: `${date}-${String(i + 1).padStart(2, '0')}`,
      siteId,
      employeeId,
      date,
      start: h(hour, minute),
      durationMin: SITES.find((s) => s.id === siteId)!.durationMin,
      status: date < today ? 'done' : 'planned',
    }))
  })
  return { weekStart, employees: EMPLOYEES, sites: SITES, shifts, absences: [] }
}

// Menneen päivän avoin vuoro suljetaan hoitamattomana, ettei se jää jonoon.
export function closePastDays(data: ScheduleData, today: string): ScheduleData {
  const isPastPlanned = (s: Shift) => s.date < today && s.status === 'planned'
  if (!data.shifts.some(isPastPlanned)) return data
  const close = (s: Shift): Shift => ({ ...s, status: 'done', ...(s.employeeId === null ? { openReason: 'Jäi hoitamatta' } : {}) })
  return { ...data, shifts: data.shifts.map((s) => (isPastPlanned(s) ? close(s) : s)) }
}

export function createInitialState(weekStart: string, today: string): AppState {
  return { version: STATE_VERSION, nextId: 1, data: createSeedData(weekStart, today), log: [], undoStack: [] }
}
