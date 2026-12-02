import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { DEMO_START_MIN, demoNow, setDemoTime } from './app/demoClock'
import { useSchedule } from './app/useSchedule'
import { absenceLabel, getEmployee, getShift, openShiftsByUrgency, shiftsOn } from './domain/schedule'
import { summarizeDay } from './domain/summary'
import { formatDayMonth, formatTime, plural, toIsoDate, weekStartOf, weekdayLong } from './domain/time'
import type { Issue } from './domain/types'
import { canOverride, validateShift } from './domain/validation'
import { AbsenceDialog } from './ui/AbsenceDialog'
import { DayTabs } from './ui/DayTabs'
import { EmployeeSheet } from './ui/EmployeeSheet'
import { EventLog } from './ui/EventLog'
import { capitalize, firstName } from './ui/format'
import { Icon } from './ui/Icon'
import { MoveConfirmDialog } from './ui/MoveConfirmDialog'
import { NewShiftDialog } from './ui/NewShiftDialog'
import { OpenShiftsPanel } from './ui/OpenShiftsPanel'
import { ScheduleBoard } from './ui/ScheduleBoard'
import { ShiftDialog } from './ui/ShiftDialog'
import { SummaryBar, type Filter } from './ui/SummaryBar'
import { Toast } from './ui/Toast'
import type { DragTarget } from './ui/useShiftDrag'

type DialogState =
  | { kind: 'shift'; shiftId: string }
  | { kind: 'new' }
  | { kind: 'absence'; employeeId: string | null }
  | { kind: 'employee'; employeeId: string }
  | { kind: 'confirmMove'; target: DragTarget; issues: Issue[] }
  | null

const DEMO_EMPLOYEE = 'e1'
const CLOCK_OPTIONS = [DEMO_START_MIN, ...Array.from({ length: 16 }, (_, i) => (5 + i) * 60)].sort((a, b) => a - b)

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}

function useMinuteClock() {
  const [now, setNow] = useState(demoNow)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(demoNow()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const [startMin, setStartMin] = useState(DEMO_START_MIN)
  const setStart = (min: number) => {
    setDemoTime(min)
    setStartMin(min)
    setNow(demoNow())
  }
  return { now, startMin, setStart }
}

export default function App() {
  const today = useMemo(() => toIsoDate(new Date()), [])
  const weekStart = weekStartOf(today)
  const { state, dispatch, reset, notice, clearNotice } = useSchedule(weekStart, today)
  const [selectedDate, setSelectedDate] = useState(today)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [focusFilter, setFocusFilter] = useState<Filter | null>(null)
  const { now: clock, startMin, setStart } = useMinuteClock()
  const wide = useMediaQuery('(min-width: 1181px)')
  const data = state.data
  const nowMin = selectedDate === today ? clock.getHours() * 60 + clock.getMinutes() : undefined
  const summary = useMemo(() => summarizeDay(data, selectedDate, nowMin), [data, selectedDate, nowMin])
  const isPast = selectedDate < today
  const open = openShiftsByUrgency(data, selectedDate)
  const pending = summary.openShiftIds.length
  const notified = summary.notifiedShiftIds.length
  const undoLabel = state.undoStack.at(-1)?.label
  const close = () => setDialog(null)

  const showShift = (shiftId: string) => {
    const decision = document.getElementById(`paatos-${shiftId}`)
    if (!decision) return setDialog({ kind: 'shift', shiftId })
    decision.scrollIntoView({ block: 'start' })
    decision.classList.remove('flash')
    requestAnimationFrame(() => decision.classList.add('flash'))
  }

  const undo = () => {
    const last = state.undoStack.at(-1)
    if (last && dispatch({ type: 'undo' }).ok) setSelectedDate(last.date)
  }

  // Veto hyväksyy varoitukset: ne näkyivät jo vedon aikana, ja siirron voi kumota.
  // Ohitettavasta säännöstä (esim. avain puuttuu) kysytään ensin vahvistus; päällekkäisyys ja poissaolo estävät.
  const moveShift = (target: DragTarget, override = false) => {
    const { shiftId, employeeId, start } = target
    const shift = getShift(data, shiftId)
    if (!override) {
      const issues = validateShift(data, { ...shift, employeeId, start })
      if (canOverride(issues)) return setDialog({ kind: 'confirmMove', target, issues })
    }
    if (shift.employeeId === null) dispatch({ type: 'assignSubstitute', shiftId, employeeId, start, acceptWarnings: true, override })
    else dispatch({ type: 'moveShift', shiftId, employeeId, date: shift.date, start, acceptWarnings: true, override })
  }

  const undoShortcut = useEffectEvent((e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select')
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing && !dialog) {
      e.preventDefault()
      undo()
    }
  })
  useEffect(() => {
    document.addEventListener('keydown', undoShortcut)
    return () => document.removeEventListener('keydown', undoShortcut)
  }, [])

  const confirmReset = () => {
    if (window.confirm('Palautetaanko esimerkkidata? Kaikki muutokset ja loki poistetaan.')) {
      reset()
      setSelectedDate(today)
      setDialog(null)
    }
  }

  const subline = [
    `${capitalize(weekdayLong(selectedDate))} ${formatDayMonth(selectedDate)}${selectedDate === today ? ' (tänään)' : ''}`,
    ...data.absences.filter((a) => a.date === selectedDate).map((a) => `${getEmployee(data, a.employeeId).name} ${absenceLabel(a)}`),
  ].join(' · ')

  const board = (
    <ScheduleBoard
      data={data}
      date={selectedDate}
      nowMin={nowMin}
      canEdit={!isPast}
      highlight={focusFilter === 'risk' ? summary.atRiskShiftIds : focusFilter === 'open' ? summary.openShiftIds : []}
      highlightEmployees={focusFilter === 'overtime' ? summary.overtime.map((o) => o.employeeId) : []}
      onShiftClick={showShift}
      onMoveShift={(target) => moveShift(target)}
      onEmployeeClick={(employeeId) => setDialog({ kind: 'employee', employeeId })}
    />
  )
  const queue = open.length > 0 && <OpenShiftsPanel data={data} date={selectedDate} nowMin={nowMin} dispatch={dispatch} />
  const log = <EventLog log={state.log} undoLabel={undoLabel} onUndo={undo} />

  return (
    <>
      <div className="app">
        <aside className="rail" aria-label="Päivät ja toiminnot">
          <div className="brand">
            <b>Vuorovahti</b>
            <span>Siivouspalvelu Kuusilahti</span>
          </div>
          <DayTabs today={today} selected={selectedDate} onSelect={setSelectedDate} data={data} />
          <div className="rail-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setDialog({ kind: 'new' })}
              disabled={isPast}
              title={isPast ? 'Mennyttä päivää ei voi suunnitella' : undefined}
            >
              <Icon name="plus" />
              Uusi vuoro
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setDialog({ kind: 'absence', employeeId: null })}
              disabled={isPast}
              title={isPast ? 'Mennyttä päivää ei voi muuttaa' : undefined}
            >
              Merkitse poissa
            </button>
          </div>
          <div className="me">
            <b>Eeva Esimerkki</b>
            Työnjohtaja
            <br />
            Kuvitteellinen demodata, tila tallentuu vain tähän selaimeen.
            <label className="demo-clock">
              Demon kello
              <select value={startMin} onChange={(e) => setStart(Number(e.target.value))}>
                {CLOCK_OPTIONS.map((min) => (
                  <option key={min} value={min}>
                    {formatTime(min)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="link" onClick={confirmReset}>
              Palauta esimerkkidata
            </button>
          </div>
        </aside>

        <main className="main">
          <h1 tabIndex={-1} aria-live="polite">
            {pending > 0
              ? `${plural(pending, 'vuoro odottaa', 'vuoroa odottaa')} päätöstäsi`
              : notified > 0
                ? `${plural(notified, 'vuoro odottaa', 'vuoroa odottaa')} yhteydenottoa asiakkaaseen`
                : 'Kaikki vuorot hoidossa'}
          </h1>
          <p className="sub">{subline}</p>
          {data.absences.length === 0 && !isPast && (
            <p className="hint">
              Kokeile poikkeusta:{' '}
              <button type="button" className="link" onClick={() => setDialog({ kind: 'absence', employeeId: DEMO_EMPLOYEE })}>
                Merkitse {firstName(getEmployee(data, DEMO_EMPLOYEE).name)} sairaaksi
              </button>
            </p>
          )}
          <SummaryBar
            data={data}
            summary={summary}
            shiftCount={shiftsOn(data, selectedDate).length}
            active={focusFilter}
            onToggle={(f) => {
              setFocusFilter((cur) => (cur === f || (f === 'open' && open[0]) ? null : f))
              if (f === 'open' && open[0]) showShift(open[0].id)
            }}
            onOpenShift={showShift}
          />
          {/* Leveällä näytöllä aikataulu saa koko leveyden ja päätökset tulevat sen alle, kapealla päätökset ensin. */}
          {wide ? (
            <>
              {board}
              <div className="work">
                {queue}
                {log}
              </div>
            </>
          ) : (
            <>
              {queue}
              {board}
              {log}
            </>
          )}
        </main>
      </div>

      {dialog?.kind === 'shift' && data.shifts.some((s) => s.id === dialog.shiftId) && (
        <ShiftDialog data={data} shiftId={dialog.shiftId} today={today} dispatch={dispatch} onClose={close} />
      )}
      {dialog?.kind === 'new' && <NewShiftDialog data={data} date={selectedDate} dispatch={dispatch} onClose={close} />}
      {dialog?.kind === 'absence' && (
        <AbsenceDialog data={data} employeeId={dialog.employeeId} date={selectedDate} dispatch={dispatch} onClose={close} />
      )}
      {dialog?.kind === 'employee' && (
        <EmployeeSheet
          data={data}
          employeeId={dialog.employeeId}
          date={selectedDate}
          canEdit={!isPast}
          onMarkAbsent={() => setDialog({ kind: 'absence', employeeId: dialog.employeeId })}
          onClearAbsence={() => {
            if (dispatch({ type: 'clearAbsence', employeeId: dialog.employeeId, date: selectedDate }).ok) close()
          }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'confirmMove' && data.shifts.some((s) => s.id === dialog.target.shiftId) && (
        <MoveConfirmDialog
          data={data}
          target={dialog.target}
          issues={dialog.issues}
          onConfirm={() => {
            close()
            moveShift(dialog.target, true)
          }}
          onClose={close}
        />
      )}

      <Toast notice={notice} repeats={notice?.text === undoLabel} onClose={clearNotice} />
    </>
  )
}
