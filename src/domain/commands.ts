import { getEmployee, getShift, getSite } from './lookup'
import { formatRange, formatTime, formatDayMonth, weekdayShort } from './time'
import type { AbsenceReason, AppState, Issue, LogEntry, ScheduleData, Shift } from './types'
import { hasErrors, validateShift, type ShiftDraft } from './validation'

export type Command =
  | {
      type: 'createShift'
      siteId: string
      employeeId: string | null
      date: string
      start: number
      acceptWarnings?: boolean
    }
  | { type: 'moveShift'; shiftId: string; employeeId: string | null; start: number; acceptWarnings?: boolean }
  | { type: 'markDone'; shiftId: string }
  | { type: 'markAbsent'; employeeId: string; date: string; fromMin: number; reason: AbsenceReason }
  | { type: 'assignSubstitute'; shiftId: string; employeeId: string; start?: number; acceptWarnings?: boolean }
  | {
      type: 'splitShift'
      shiftId: string
      parts: [SplitPartInput, SplitPartInput]
      acceptWarnings?: boolean
    }
  | { type: 'markCustomerNotice'; shiftId: string; message: string }
  | { type: 'undo' }

export interface SplitPartInput {
  employeeId: string
  start: number
  durationMin: number
}

export interface CommandContext {
  /** ISO-aikaleima lokia varten (annetaan ulkoa, jotta logiikka pysyy puhtaana). */
  now: string
  actor: string
}

export type CommandResult =
  | { ok: true; state: AppState; message: string; openedShiftIds?: string[] }
  | { ok: false; state: AppState; message: string; issues: Issue[]; needsConfirmation: boolean }

export const MAX_UNDO = 50

function shiftLabel(data: ScheduleData, shift: Pick<Shift, 'siteId' | 'date' | 'start' | 'durationMin'>): string {
  const site = getSite(data, shift.siteId)
  return `${site.name} ${weekdayShort(shift.date)} ${formatDayMonth(shift.date)} ${formatRange(shift.start, shift.start + shift.durationMin)}`
}

function nameOf(data: ScheduleData, employeeId: string | null): string {
  return employeeId ? getEmployee(data, employeeId).name : 'avoin'
}

function commit(
  state: AppState,
  data: ScheduleData,
  message: string,
  ctx: CommandContext,
  extra: { openedShiftIds?: string[] } = {},
): CommandResult {
  const entry: LogEntry = { id: `log-${state.log.length + 1}`, at: ctx.now, actor: ctx.actor, message }
  return {
    ok: true,
    message,
    ...extra,
    state: {
      ...state,
      data,
      log: [...state.log, entry],
      undoStack: [...state.undoStack, { label: message, data: state.data }].slice(-MAX_UNDO),
    },
  }
}

function reject(state: AppState, message: string, issues: Issue[] = []): CommandResult {
  const needsConfirmation = issues.length > 0 && !hasErrors(issues)
  return { ok: false, state, message, issues, needsConfirmation }
}

/** Tarkistaa luonnoksen: virheet estävät aina, varoitukset vaativat erillisen vahvistuksen. */
function gate(
  state: AppState,
  issues: Issue[],
  acceptWarnings: boolean | undefined,
): CommandResult | null {
  if (hasErrors(issues)) return reject(state, 'Muutosta ei voi tehdä – korjaa estävät ongelmat.', issues)
  if (issues.length > 0 && !acceptWarnings) {
    return reject(state, 'Muutos aiheuttaa varoituksia. Vahvista, jos haluat jatkaa.', issues)
  }
  return null
}

function nextId(state: AppState, suffix: string): string {
  return `sh-${state.log.length + 1}${suffix}`
}

function replaceShift(data: ScheduleData, shift: Shift): ScheduleData {
  return { ...data, shifts: data.shifts.map((s) => (s.id === shift.id ? shift : s)) }
}

/**
 * Kaikki tilamuutokset kulkevat tämän puhtaan funktion kautta: validointi, tapahtumaloki ja
 * kumoa-pino. Palauttaa aina uuden tilan (tai alkuperäisen, jos muutos hylättiin).
 */
export function applyCommand(state: AppState, command: Command, ctx: CommandContext): CommandResult {
  const data = state.data
  switch (command.type) {
    case 'undo': {
      const last = state.undoStack[state.undoStack.length - 1]
      if (!last) return reject(state, 'Ei kumottavia muutoksia.')
      const message = `Kumottu: ${last.label}`
      const entry: LogEntry = { id: `log-${state.log.length + 1}`, at: ctx.now, actor: ctx.actor, message }
      return {
        ok: true,
        message,
        state: { ...state, data: last.data, log: [...state.log, entry], undoStack: state.undoStack.slice(0, -1) },
      }
    }

    case 'createShift': {
      const site = getSite(data, command.siteId)
      const draft: ShiftDraft = {
        siteId: site.id,
        employeeId: command.employeeId,
        date: command.date,
        start: command.start,
        durationMin: site.durationMin,
      }
      const blocked = gate(state, validateShift(data, draft), command.acceptWarnings)
      if (blocked) return blocked
      const shift: Shift = {
        id: nextId(state, 'n'),
        ...draft,
        status: 'planned',
        ...(command.employeeId === null ? { openReason: 'Uusi vuoro ilman tekijää' } : {}),
      }
      return commit(
        state,
        { ...data, shifts: [...data.shifts, shift] },
        `Uusi vuoro: ${shiftLabel(data, shift)} → ${nameOf(data, shift.employeeId)}`,
        ctx,
      )
    }

    case 'moveShift': {
      const shift = getShift(data, command.shiftId)
      if (shift.status === 'done') return reject(state, 'Valmiiksi merkittyä vuoroa ei voi siirtää.')
      const updated: Shift = { ...shift, employeeId: command.employeeId, start: command.start }
      if (command.employeeId === null) updated.openReason = 'Siirretty avoimeksi'
      else delete updated.openReason
      delete updated.customerNotice
      const blocked = gate(state, validateShift(data, updated), command.acceptWarnings)
      if (blocked) return blocked
      const changes: string[] = []
      if (shift.employeeId !== command.employeeId) {
        changes.push(`${nameOf(data, shift.employeeId)} → ${nameOf(data, command.employeeId)}`)
      }
      if (shift.start !== command.start) changes.push(`klo ${formatTime(shift.start)} → ${formatTime(command.start)}`)
      if (changes.length === 0) return reject(state, 'Ei muutoksia.')
      return commit(state, replaceShift(data, updated), `Siirto: ${shiftLabel(data, shift)}: ${changes.join(', ')}`, ctx)
    }

    case 'markDone': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId === null) return reject(state, 'Avointa vuoroa ei voi merkitä valmiiksi.')
      if (shift.status === 'done') return reject(state, 'Vuoro on jo valmis.')
      return commit(
        state,
        replaceShift(data, { ...shift, status: 'done' }),
        `Valmis: ${shiftLabel(data, shift)} (${nameOf(data, shift.employeeId)})`,
        ctx,
      )
    }

    case 'markAbsent': {
      const employee = getEmployee(data, command.employeeId)
      const fromText = command.fromMin === 0 ? 'koko päivä' : `klo ${formatTime(command.fromMin)} alkaen`
      const reasonText = command.reason === 'sairas' ? 'sairas' : 'poissa'
      const toOpen = data.shifts.filter(
        (s) =>
          s.employeeId === employee.id &&
          s.date === command.date &&
          s.status !== 'done' &&
          s.start + s.durationMin > command.fromMin,
      )
      const openReason = `${employee.name} ${reasonText}${command.fromMin === 0 ? '' : ` klo ${formatTime(command.fromMin)} alkaen`}`
      const openIds = new Set(toOpen.map((s) => s.id))
      const absences = [
        ...data.absences.filter((a) => !(a.employeeId === employee.id && a.date === command.date)),
        {
          id: `ab-${state.log.length + 1}`,
          employeeId: employee.id,
          date: command.date,
          fromMin: command.fromMin,
          reason: command.reason,
        },
      ]
      const shifts = data.shifts.map((s) =>
        openIds.has(s.id) ? { ...s, employeeId: null, openReason } : s,
      )
      const opened = toOpen.length === 0 ? 'ei avautuvia vuoroja' : `${toOpen.length} vuoroa avautui`
      return commit(
        state,
        { ...data, absences, shifts },
        `Poissaolo: ${employee.name} ${reasonText} ${weekdayShort(command.date)} ${formatDayMonth(command.date)} (${fromText}) – ${opened}`,
        ctx,
        { openedShiftIds: toOpen.map((s) => s.id) },
      )
    }

    case 'assignSubstitute': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vuorolla on jo tekijä.')
      const start = command.start ?? shift.start
      const updated: Shift = { ...shift, employeeId: command.employeeId, start }
      delete updated.openReason
      delete updated.customerNotice
      const blocked = gate(state, validateShift(data, updated), command.acceptWarnings)
      if (blocked) return blocked
      const moved = start !== shift.start ? `, siirretty klo ${formatTime(shift.start)} → ${formatTime(start)}` : ''
      return commit(
        state,
        replaceShift(data, updated),
        `Sijainen: ${nameOf(data, command.employeeId)} → ${shiftLabel(data, shift)}${moved}${shift.openReason ? ` (syy: ${shift.openReason})` : ''}`,
        ctx,
      )
    }

    case 'splitShift': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vain avoimen vuoron voi jakaa.')
      const [a, b] = command.parts
      if (a.employeeId === b.employeeId) return reject(state, 'Jaon osat tarvitsevat kaksi eri tekijää.')
      if (a.durationMin + b.durationMin !== shift.durationMin) {
        return reject(state, 'Osien kestojen summa ei vastaa alkuperäistä vuoroa.')
      }
      const parts: Shift[] = [a, b].map((p, i) => ({
        id: nextId(state, i === 0 ? 'a' : 'b'),
        siteId: shift.siteId,
        date: shift.date,
        employeeId: p.employeeId,
        start: p.start,
        durationMin: p.durationMin,
        status: 'planned',
        splitFrom: shift.id,
      }))
      const [pa, pb] = parts as [Shift, Shift]
      const issues = [
        ...validateShift(data, pa, { ignoreShiftIds: [shift.id], extraShifts: [pb] }),
        ...validateShift(data, pb, { ignoreShiftIds: [shift.id], extraShifts: [pa] }),
      ]
      const blocked = gate(state, issues, command.acceptWarnings)
      if (blocked) return blocked
      return commit(
        state,
        { ...data, shifts: [...data.shifts.filter((s) => s.id !== shift.id), pa, pb] },
        `Jaettu kahdelle: ${shiftLabel(data, shift)} → ${nameOf(data, pa.employeeId)} ${formatRange(pa.start, pa.start + pa.durationMin)} + ${nameOf(data, pb.employeeId)} ${formatRange(pb.start, pb.start + pb.durationMin)}`,
        ctx,
      )
    }

    case 'markCustomerNotice': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vuorolla on tekijä – ilmoitusta ei tarvita.')
      return commit(
        state,
        replaceShift(data, { ...shift, customerNotice: { message: command.message } }),
        `Asiakkaalle ilmoitettava: ${shiftLabel(data, shift)} (viestipohja luotu, ei lähetetty)`,
        ctx,
      )
    }
  }
}
