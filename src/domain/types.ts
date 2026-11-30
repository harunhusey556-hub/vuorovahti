export type RegionId = 'keskusta' | 'rantala' | 'mantymaki' | 'tehdasalue' | 'kuusikallio'
export type Qualification = 'sairaala' | 'lattianhoito'

export interface Site {
  id: string
  name: string
  shortName: string
  customer: string
  contactName: string
  address: string
  region: RegionId
  durationMin: number
  requiredQualifications: Qualification[]
  accessKey: string | null
  window: { start: number; end: number; label: string }
}

export interface Employee {
  id: string
  name: string
  qualifications: Qualification[]
  homeRegion: RegionId
  contractHoursWeek: number
  // Viikon muut jo tehdyt tunnit (koulutus, keikat), jotka eivät näy vuoroina.
  loggedHoursWeek: number
  keys: string[]
}

export interface Shift {
  id: string
  siteId: string
  employeeId: string | null
  date: string
  start: number
  durationMin: number
  status: 'planned' | 'done'
  openReason?: string
  openedFrom?: string
  customerNotice?: { message: string }
  splitFrom?: string
}

export type AbsenceReason = 'sairas' | 'muu'

export interface Absence {
  id: string
  employeeId: string
  date: string
  fromMin: number // 0 = koko päivä
  toMin?: number // puuttuu = päivän loppuun
  reason: AbsenceReason
  note?: string
}

export interface ScheduleData {
  weekStart: string
  employees: Employee[]
  sites: Site[]
  shifts: Shift[]
  absences: Absence[]
}

export interface LogEntry {
  id: string
  at: string
  actor: string
  message: string
}

export interface AppState {
  version: number
  // Kasvaa jokaisella muutoksella eikä palaa kumottaessa, joten id:t eivät toistu.
  nextId: number
  data: ScheduleData
  log: LogEntry[]
  undoStack: { label: string; date: string; data: ScheduleData }[]
}

export interface Issue {
  code: 'overlap' | 'qualification' | 'key' | 'window' | 'travel' | 'absent' | 'weekly-hours'
  severity: 'error' | 'warning'
  message: string
}
