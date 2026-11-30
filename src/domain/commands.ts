import { getEmployee, getShift, getSite, shiftEnd, shiftRange } from './schedule'
import type { SplitPart } from './substitutes'
import { formatDayMonth, formatTime, weekdayShort } from './time'
import type { AbsenceReason, AppState, Issue, ScheduleData, Shift } from './types'
import { hasErrors, validateShift, type ShiftDraft } from './validation'

type SplitPartInput = Pick<SplitPart, 'employeeId' | 'start' | 'durationMin'>

const MAX_UNDO = 50

export type Command =
  | { type: 'createShift'; siteId: string; employeeId: string | null; date: string; start: number; acceptWarnings?: boolean }
  | { type: 'moveShift'; shiftId: string; employeeId: string | null; start: number; acceptWarnings?: boolean }
  | { type: 'markDone'; shiftId: string }
  | { type: 'markAbsent'; employeeId: string; date: string; fromMin: number; reason: AbsenceReason }
  | { type: 'assignSubstitute'; shiftId: string; employeeId: string; start?: number; acceptWarnings?: boolean }
  | { type: 'splitShift'; shiftId: string; parts: [SplitPartInput, SplitPartInput]; acceptWarnings?: boolean }
  | { type: 'markCustomerNotice'; shiftId: string; message: string }
  | { type: 'undo' }

// Aika ja tekijä tulevat kutsujalta, jotta applyCommand pysyy puhtaana ja testattavana.
interface CommandContext {
  now: string
  actor: string
}

export type CommandResult =
  | { ok: true; state: AppState; message: string }
  | { ok: false; state: AppState; message: string; issues: Issue[]; needsConfirmation: boolean }

function shiftLabel(data: ScheduleData, shift: Pick<Shift, 'siteId' | 'date' | 'start' | 'durationMin'>): string {
  return `${getSite(data, shift.siteId).name} ${weekdayShort(shift.date)} ${formatDayMonth(shift.date)} ${shiftRange(shift)}`
}

function nameOf(data: ScheduleData, employeeId: string | null): string {
  return employeeId ? getEmployee(data, employeeId).name : 'avoin'
}

export function shiftsOpenedByAbsence(data: ScheduleData, employeeId: string, date: string, fromMin: number): Shift[] {
  return data.shifts
    .filter((s) => s.employeeId === employeeId && s.date === date && s.status !== 'done' && shiftEnd(s) > fromMin)
    .sort((a, b) => a.start - b.start)
}

function withLog(state: AppState, message: string, ctx: CommandContext, data: ScheduleData, undoStack: AppState['undoStack']): CommandResult {
  const entry = { id: `log-${state.log.length + 1}`, at: ctx.now, actor: ctx.actor, message }
  return { ok: true, message, state: { ...state, data, log: [...state.log, entry], undoStack } }
}

function commit(state: AppState, data: ScheduleData, message: string, ctx: CommandContext): CommandResult {
  return withLog(state, message, ctx, data, [...state.undoStack, { label: message, data: state.data }].slice(-MAX_UNDO))
}

function reject(state: AppState, message: string, issues: Issue[] = []): CommandResult {
  return { ok: false, state, message, issues, needsConfirmation: issues.length > 0 && !hasErrors(issues) }
}

function gate(state: AppState, issues: Issue[], acceptWarnings?: boolean): CommandResult | null {
  if (hasErrors(issues)) return reject(state, 'Muutosta ei voi tehdä – korjaa estävät ongelmat.', issues)
  if (issues.length > 0 && !acceptWarnings) return reject(state, 'Muutos aiheuttaa varoituksia. Vahvista, jos haluat jatkaa.', issues)
  return null
}

const nextShiftId = (state: AppState, suffix: string) => `sh-${state.log.length + 1}${suffix}`

function replaceShift(data: ScheduleData, shift: Shift): ScheduleData {
  return { ...data, shifts: data.shifts.map((s) => (s.id === shift.id ? shift : s)) }
}

function reassigned(shift: Shift, employeeId: string | null, start: number): Shift {
  const next = { ...shift, employeeId, start }
  delete next.openReason
  delete next.openedFrom
  delete next.customerNotice
  return next
}

export function applyCommand(state: AppState, command: Command, ctx: CommandContext): CommandResult {
  const { data } = state
  switch (command.type) {
    case 'undo': {
      const last = state.undoStack.at(-1)
      if (!last) return reject(state, 'Ei kumottavia muutoksia.')
      return withLog(state, `Kumottu: ${last.label}`, ctx, last.data, state.undoStack.slice(0, -1))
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
        id: nextShiftId(state, 'n'),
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
      const updated = reassigned(shift, command.employeeId, command.start)
      if (command.employeeId === null) updated.openReason = 'Siirretty avoimeksi'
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
      const { employeeId, date, fromMin, reason } = command
      const employee = getEmployee(data, employeeId)
      const reasonText = reason === 'sairas' ? 'sairas' : 'poissa'
      const from = fromMin === 0 ? null : `klo ${formatTime(fromMin)} alkaen`
      const openReason = from ? `${employee.name} ${reasonText} ${from}` : `${employee.name} ${reasonText}`
      const opened = new Set(shiftsOpenedByAbsence(data, employeeId, date, fromMin).map((s) => s.id))
      const absences = [
        ...data.absences.filter((a) => !(a.employeeId === employeeId && a.date === date)),
        { id: `ab-${state.log.length + 1}`, employeeId, date, fromMin, reason },
      ]
      const shifts = data.shifts.map((s) => (opened.has(s.id) ? { ...s, employeeId: null, openReason, openedFrom: employeeId } : s))
      const summary = opened.size === 0 ? 'ei avautuvia vuoroja' : `${opened.size} vuoroa avautui`
      return commit(
        state,
        { ...data, absences, shifts },
        `Poissaolo: ${employee.name} ${reasonText} ${weekdayShort(date)} ${formatDayMonth(date)} (${from ?? 'koko päivä'}) – ${summary}`,
        ctx,
      )
    }

    case 'assignSubstitute': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vuorolla on jo tekijä.')
      const start = command.start ?? shift.start
      const updated = reassigned(shift, command.employeeId, start)
      const blocked = gate(state, validateShift(data, updated), command.acceptWarnings)
      if (blocked) return blocked
      const moved = start !== shift.start ? `, siirretty klo ${formatTime(shift.start)} → ${formatTime(start)}` : ''
      const why = shift.openReason ? ` (syy: ${shift.openReason})` : ''
      return commit(
        state,
        replaceShift(data, updated),
        `Sijainen: ${nameOf(data, command.employeeId)} → ${shiftLabel(data, shift)}${moved}${why}`,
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
      const part = (p: SplitPartInput, suffix: string): Shift => ({
        id: nextShiftId(state, suffix),
        siteId: shift.siteId,
        date: shift.date,
        employeeId: p.employeeId,
        start: p.start,
        durationMin: p.durationMin,
        status: 'planned',
        splitFrom: shift.id,
      })
      const pa = part(a, 'a')
      const pb = part(b, 'b')
      const issues = [
        ...validateShift(data, pa, { ignoreShiftIds: [shift.id], extraShifts: [pb] }),
        ...validateShift(data, pb, { ignoreShiftIds: [shift.id], extraShifts: [pa] }),
      ]
      const blocked = gate(state, issues, command.acceptWarnings)
      if (blocked) return blocked
      return commit(
        state,
        { ...data, shifts: [...data.shifts.filter((s) => s.id !== shift.id), pa, pb] },
        `Jaettu kahdelle: ${shiftLabel(data, shift)} → ${nameOf(data, pa.employeeId)} ${shiftRange(pa)} + ${nameOf(data, pb.employeeId)} ${shiftRange(pb)}`,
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
