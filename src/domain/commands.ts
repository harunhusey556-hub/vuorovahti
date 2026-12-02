import { absenceCovers, absenceLabel, getEmployee, getShift, getSite, shiftEnd, shiftRange } from './schedule'
import type { SplitPart } from './substitutes'
import { formatDayMonth, formatTime, plural, weekdayShort } from './time'
import type { Absence, AbsenceReason, AppState, Issue, ScheduleData, Shift } from './types'
import { hasErrors, isOverridable, OVERRIDE_LABELS, validateShift, type ShiftDraft } from './validation'

type SplitPartInput = Pick<SplitPart, 'employeeId' | 'start' | 'durationMin'>

const MAX_UNDO = 50

export type Command =
  | { type: 'createShift'; siteId: string; employeeId: string | null; date: string; start: number; acceptWarnings?: boolean }
  | { type: 'moveShift'; shiftId: string; employeeId: string | null; date: string; start: number; acceptWarnings?: boolean; override?: boolean }
  | { type: 'markDone'; shiftId: string }
  | { type: 'markAbsent'; employeeId: string; date: string; fromMin: number; toMin?: number; reason: AbsenceReason; note?: string }
  | { type: 'clearAbsence'; employeeId: string; date: string }
  | { type: 'assignSubstitute'; shiftId: string; employeeId: string; start?: number; acceptWarnings?: boolean; override?: boolean }
  | { type: 'splitShift'; shiftId: string; parts: [SplitPartInput, SplitPartInput]; acceptWarnings?: boolean }
  | { type: 'markCustomerNotice'; shiftId: string; message: string }
  | { type: 'undo' }

// Aika, päivä ja tekijä tulevat kutsujalta, jotta applyCommand pysyy puhtaana ja testattavana.
interface CommandContext {
  now: string
  today: string
  actor: string
}

export type CommandResult =
  | { ok: true; state: AppState; message: string }
  | { ok: false; state: AppState; message: string; issues: Issue[]; needsConfirmation: boolean }

const dayLabel = (date: string) => `${weekdayShort(date)} ${formatDayMonth(date)}`

function shiftLabel(data: ScheduleData, shift: Pick<Shift, 'siteId' | 'date' | 'start' | 'durationMin'>): string {
  return `${getSite(data, shift.siteId).name} ${dayLabel(shift.date)} ${shiftRange(shift)}`
}

function nameOf(data: ScheduleData, employeeId: string | null): string {
  return employeeId ? getEmployee(data, employeeId).name : 'avoin'
}

// Vuorosta avautuu vain poissaolon kattama osa; sitä ennen ja sen jälkeen olevat osat jäävät tekijälle.
export function shiftsOpenedByAbsence(
  data: ScheduleData,
  employeeId: string,
  date: string,
  span: Pick<Absence, 'fromMin' | 'toMin'>,
): Shift[] {
  return data.shifts
    .filter((s) => s.employeeId === employeeId && s.date === date && s.status !== 'done' && absenceCovers(span, s.start, shiftEnd(s)))
    .map((s) => {
      const start = Math.max(s.start, span.fromMin)
      const end = Math.min(shiftEnd(s), span.toMin ?? Infinity)
      return { ...s, start, durationMin: end - start }
    })
    .sort((a, b) => a.start - b.start)
}

function commit(
  state: AppState,
  data: ScheduleData,
  message: string,
  ctx: CommandContext,
  date: string,
  undoStack = [...state.undoStack, { label: message, date, data: state.data }].slice(-MAX_UNDO),
): CommandResult {
  const entry = { id: `log-${state.nextId}`, at: ctx.now, actor: ctx.actor, message }
  return { ok: true, message, state: { ...state, nextId: state.nextId + 1, data, log: [...state.log, entry], undoStack } }
}

function reject(state: AppState, message: string, issues: Issue[] = []): CommandResult {
  return { ok: false, state, message, issues, needsConfirmation: issues.length > 0 && !hasErrors(issues) }
}

// override: työnjohtaja on vahvistanut poikkeuksen; se ohittaa vain ohitettavat säännöt (OVERRIDE_LABELS).
function gate(state: AppState, issues: Issue[], acceptWarnings?: boolean, override?: boolean): CommandResult | null {
  const blocking = issues.filter((i) => i.severity === 'error' && !(override && isOverridable(i)))
  // Ehdoton syy (päällekkäisyys, poissaolo) kerrotaan ensin: sitä ei voi ohittaa vahvistuksellakaan.
  const error = blocking.find((i) => !isOverridable(i)) ?? blocking[0]
  if (error) return reject(state, `Muutosta ei voi tehdä. ${error.message}`, issues)
  if (issues.length > 0 && !acceptWarnings && !override) return reject(state, 'Muutos aiheuttaa varoituksia. Vahvista, jos haluat jatkaa.', issues)
  return null
}

// Lokiin jää, mistä säännöistä poikettiin.
function exceptionNote(issues: Issue[]): string {
  const labels = [...new Set(issues.filter((i) => i.severity === 'error').map((i) => OVERRIDE_LABELS[i.code] ?? i.message))]
  return labels.length > 0 ? ` (vahvistettu poikkeus: ${labels.join(', ')})` : ''
}

const newId = (state: AppState, prefix: string) => `${prefix}-${state.nextId}`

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

// Palauttaa poissaolon avaamat, yhä avoimet vuorot tekijälleen ja yhdistää katkaistun vuoron takaisin.
function withoutAbsence(data: ScheduleData, employeeId: string, date: string) {
  let shifts = data.shifts
  let restored = 0
  for (const open of data.shifts) {
    if (open.openedFrom !== employeeId || open.date !== date || open.employeeId !== null) continue
    restored++
    const keptPart = (s: Shift) => s.id !== open.id && s.employeeId === employeeId && s.status === 'planned'
    const head = shifts.find((s) => keptPart(s) && s.id === open.splitFrom && shiftEnd(s) === open.start)
    const tail = shifts.find((s) => keptPart(s) && s.splitFrom === (open.splitFrom ?? open.id) && s.start === shiftEnd(open))
    const merged = head ?? reassigned(open, employeeId, open.start)
    const durationMin = (head?.durationMin ?? 0) + open.durationMin + (tail?.durationMin ?? 0)
    shifts = shifts.flatMap((s) => (s.id === merged.id ? [{ ...merged, durationMin }] : s.id === open.id || s.id === tail?.id ? [] : [s]))
  }
  const absences = data.absences.filter((a) => !(a.employeeId === employeeId && a.date === date))
  return { data: { ...data, shifts, absences }, restored }
}

export function applyCommand(state: AppState, command: Command, ctx: CommandContext): CommandResult {
  const { data } = state
  switch (command.type) {
    case 'undo': {
      const last = state.undoStack.at(-1)
      if (!last) return reject(state, 'Ei kumottavia muutoksia.')
      return commit(state, last.data, `Kumottu: ${last.label}`, ctx, last.date, state.undoStack.slice(0, -1))
    }

    case 'createShift': {
      if (command.date < ctx.today) return reject(state, 'Mennyttä päivää ei voi suunnitella.')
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
        id: newId(state, 'sh'),
        ...draft,
        status: 'planned',
        ...(command.employeeId === null ? { openReason: 'Uusi vuoro ilman tekijää' } : {}),
      }
      return commit(
        state,
        { ...data, shifts: [...data.shifts, shift] },
        `Uusi vuoro: ${shiftLabel(data, shift)} → ${nameOf(data, shift.employeeId)}`,
        ctx,
        shift.date,
      )
    }

    case 'moveShift': {
      const shift = getShift(data, command.shiftId)
      if (shift.status === 'done') return reject(state, 'Valmiiksi merkittyä vuoroa ei voi siirtää.')
      if (command.date < ctx.today) return reject(state, 'Vuoroa ei voi siirtää menneelle päivälle.')
      const updated = { ...reassigned(shift, command.employeeId, command.start), date: command.date }
      if (command.employeeId === null) updated.openReason = 'Siirretty avoimeksi'
      const issues = validateShift(data, updated)
      const blocked = gate(state, issues, command.acceptWarnings, command.override)
      if (blocked) return blocked
      const changes: string[] = []
      if (shift.employeeId !== command.employeeId) {
        changes.push(`${nameOf(data, shift.employeeId)} → ${nameOf(data, command.employeeId)}`)
      }
      if (shift.date !== command.date) changes.push(`${dayLabel(shift.date)} → ${dayLabel(command.date)}`)
      if (shift.start !== command.start) changes.push(`klo ${formatTime(shift.start)} → ${formatTime(command.start)}`)
      if (changes.length === 0) return reject(state, 'Ei muutoksia.')
      const note = command.override ? exceptionNote(issues) : ''
      return commit(state, replaceShift(data, updated), `Siirto: ${shiftLabel(data, shift)}: ${changes.join(', ')}${note}`, ctx, shift.date)
    }

    case 'markDone': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId === null) return reject(state, 'Avointa vuoroa ei voi merkitä valmiiksi.')
      if (shift.status === 'done') return reject(state, 'Vuoro on jo valmis.')
      if (shift.date > ctx.today) return reject(state, 'Tulevaa vuoroa ei voi merkitä valmiiksi.')
      return commit(
        state,
        replaceShift(data, { ...shift, status: 'done' }),
        `Valmis: ${shiftLabel(data, shift)} (${nameOf(data, shift.employeeId)})`,
        ctx,
        shift.date,
      )
    }

    case 'markAbsent': {
      const { employeeId, date, fromMin, toMin, reason } = command
      const note = reason === 'muu' ? command.note?.trim() || undefined : undefined
      if (date < ctx.today) return reject(state, 'Mennyttä päivää ei voi muuttaa.')
      if (toMin !== undefined && toMin <= fromMin) return reject(state, 'Poissaolon loppuajan pitää olla alkuajan jälkeen.')
      const employee = getEmployee(data, employeeId)
      const absence: Absence = { id: newId(state, 'ab'), employeeId, date, fromMin, reason, ...(toMin !== undefined && { toMin }), ...(note && { note }) }
      const label = absenceLabel(absence)
      // Uusi merkintä korvaa aiemman: ensin palautetaan aiemman avaamat vuorot.
      const base = withoutAbsence(data, employeeId, date).data
      const opened = shiftsOpenedByAbsence(base, employeeId, date, absence)
      const openFields = { employeeId: null, openReason: `${employee.name} ${label}`, openedFrom: employeeId }
      let pieces = 0
      const pieceId = () => `${newId(state, 'sh')}-${++pieces}`
      let shifts = base.shifts
      for (const part of opened) {
        const original = getShift(base, part.id)
        const head = part.start > original.start && { ...original, durationMin: part.start - original.start }
        const open = head ? { ...part, ...openFields, id: pieceId(), splitFrom: original.id } : { ...part, ...openFields }
        const tailStart = shiftEnd(part)
        const tail = tailStart < shiftEnd(original) && {
          ...original,
          id: pieceId(),
          start: tailStart,
          durationMin: shiftEnd(original) - tailStart,
          splitFrom: original.id,
        }
        shifts = shifts.flatMap((s) => (s.id === original.id ? [head, open, tail].filter((p): p is Shift => !!p) : [s]))
      }
      const absences = [...base.absences, absence]
      const summary = opened.length === 0 ? 'ei avautuvia vuoroja' : `${plural(opened.length, 'vuoro', 'vuoroa')} avautui`
      return commit(
        state,
        { ...base, absences, shifts },
        `Poissaolo: ${employee.name} ${label} ${dayLabel(date)} – ${summary}`,
        ctx,
        date,
      )
    }

    case 'clearAbsence': {
      const { employeeId, date } = command
      if (date < ctx.today) return reject(state, 'Mennyttä päivää ei voi muuttaa.')
      if (!data.absences.some((a) => a.employeeId === employeeId && a.date === date)) {
        return reject(state, 'Poissaoloa ei ole merkitty.')
      }
      const { data: next, restored } = withoutAbsence(data, employeeId, date)
      const summary = restored === 0 ? 'ei palautettavia vuoroja' : `${plural(restored, 'vuoro', 'vuoroa')} palautettiin`
      return commit(state, next, `Poissaolo peruttu: ${nameOf(data, employeeId)} ${dayLabel(date)} – ${summary}`, ctx, date)
    }

    case 'assignSubstitute': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vuorolla on jo tekijä.')
      const start = command.start ?? shift.start
      const updated = reassigned(shift, command.employeeId, start)
      const issues = validateShift(data, updated)
      const blocked = gate(state, issues, command.acceptWarnings, command.override)
      if (blocked) return blocked
      const moved = start !== shift.start ? `, siirretty klo ${formatTime(shift.start)} → ${formatTime(start)}` : ''
      const why = (shift.openReason ? ` (syy: ${shift.openReason})` : '') + (command.override ? exceptionNote(issues) : '')
      return commit(
        state,
        replaceShift(data, updated),
        `Sijainen: ${nameOf(data, command.employeeId)} → ${shiftLabel(data, shift)}${moved}${why}`,
        ctx,
        shift.date,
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
        id: `${newId(state, 'sh')}${suffix}`,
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
        shift.date,
      )
    }

    case 'markCustomerNotice': {
      const shift = getShift(data, command.shiftId)
      if (shift.employeeId !== null) return reject(state, 'Vuorolla on tekijä – ilmoitusta ei tarvita.')
      if (shift.customerNotice) return reject(state, 'Asiakkaalle on jo merkitty ilmoitus.')
      return commit(
        state,
        replaceShift(data, { ...shift, customerNotice: { message: command.message } }),
        `Asiakkaalle ilmoitettava: ${shiftLabel(data, shift)} (viestipohja luotu, ei lähetetty)`,
        ctx,
        shift.date,
      )
    }
  }
}
