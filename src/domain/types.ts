/** Alueet kuvitteellisessa Kuusilahden kaupungissa. */
export type RegionId = 'keskusta' | 'rantala' | 'mantymaki' | 'tehdasalue' | 'kuusikallio'

/** Pätevyydet, joita osa kohteista vaatii. */
export type Qualification = 'sairaala' | 'lattianhoito'

/** Kellonaika minuutteina vuorokauden alusta (esim. 6.30 = 390). */
export type Minutes = number

/** Päivämäärä muodossa YYYY-MM-DD. */
export type IsoDate = string

export interface TimeWindow {
  start: Minutes
  end: Minutes
  /** Asiakkaan sanoin, esim. "Ennen vastaanoton avautumista". */
  label: string
}

export interface Site {
  id: string
  name: string
  customer: string
  contactName: string
  address: string
  region: RegionId
  /** Normaali siivouksen kesto minuutteina. */
  durationMin: number
  requiredQualifications: Qualification[]
  /** Avaimen tai kulkukortin tunniste; null = ei tarvita. */
  accessKey: string | null
  window: TimeWindow
}

export interface Employee {
  id: string
  name: string
  qualifications: Qualification[]
  homeRegion: RegionId
  /** Sopimuksen mukaiset viikkotunnit. */
  contractHoursWeek: number
  /** Tällä viikolla jo kirjatut muut tunnit (esim. koulutus, ikkunanpesukeikka). */
  loggedHoursWeek: number
  keys: string[]
}

export type ShiftStatus = 'planned' | 'done'

export interface Shift {
  id: string
  siteId: string
  /** null = avoin vuoro, jolle ei ole tekijää. */
  employeeId: string | null
  date: IsoDate
  start: Minutes
  durationMin: number
  status: ShiftStatus
  /** Miksi vuoro on avoin (esim. "Mikko Moppinen sairas"). */
  openReason?: string
  /** Vuoro on merkitty asiakkaalle ilmoitettavaksi; viestipohja talteen. */
  customerNotice?: { message: string }
  /** Jos vuoro on syntynyt jakamalla, alkuperäisen vuoron id. */
  splitFrom?: string
}

export type AbsenceReason = 'sairas' | 'muu'

export interface Absence {
  id: string
  employeeId: string
  date: IsoDate
  /** Poissa tästä kellonajasta alkaen; 0 = koko päivä. */
  fromMin: Minutes
  reason: AbsenceReason
}

export interface ScheduleData {
  weekStart: IsoDate
  employees: Employee[]
  sites: Site[]
  shifts: Shift[]
  absences: Absence[]
}

export interface LogEntry {
  id: string
  /** ISO-aikaleima. */
  at: string
  actor: string
  message: string
}

export interface UndoEntry {
  label: string
  data: ScheduleData
}

export interface AppState {
  version: number
  data: ScheduleData
  log: LogEntry[]
  undoStack: UndoEntry[]
}

export type Severity = 'error' | 'warning'

export type IssueCode =
  | 'overlap'
  | 'qualification'
  | 'key'
  | 'window'
  | 'travel'
  | 'absent'
  | 'weekly-hours'

export interface Issue {
  code: IssueCode
  severity: Severity
  message: string
}
