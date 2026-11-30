import { useEffect, useMemo, useState } from 'react'
import { useSchedule } from './app/useSchedule'
import { absenceLabel, getEmployee, openShiftsByUrgency, shiftsOn } from './domain/schedule'
import { summarizeDay } from './domain/summary'
import { formatDayMonth, plural, toIsoDate, weekStartOf, weekdayLong } from './domain/time'
import { AbsenceDialog } from './ui/AbsenceDialog'
import { DayTabs } from './ui/DayTabs'
import { EmployeeSheet } from './ui/EmployeeSheet'
import { EventLog } from './ui/EventLog'
import { capitalize, firstName } from './ui/format'
import { Icon } from './ui/Icon'
import { NewShiftDialog } from './ui/NewShiftDialog'
import { OpenShiftsPanel } from './ui/OpenShiftsPanel'
import { ScheduleBoard } from './ui/ScheduleBoard'
import { ShiftDialog } from './ui/ShiftDialog'
import { SummaryBar, type Filter } from './ui/SummaryBar'
import { Toast } from './ui/Toast'

type DialogState =
  | { kind: 'shift'; shiftId: string }
  | { kind: 'new' }
  | { kind: 'absence'; employeeId: string | null }
  | { kind: 'employee'; employeeId: string }
  | null

const DEMO_EMPLOYEE = 'e1'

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
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export default function App() {
  const today = useMemo(() => toIsoDate(new Date()), [])
  const weekStart = weekStartOf(today)
  const { state, dispatch, reset, notice, clearNotice } = useSchedule(weekStart, today)
  const [selectedDate, setSelectedDate] = useState(today)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [focusFilter, setFocusFilter] = useState<Filter | null>(null)
  const clock = useMinuteClock()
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
      onEmployeeClick={(employeeId) => setDialog({ kind: 'employee', employeeId })}
      onMarkAbsent={(employeeId) => setDialog({ kind: 'absence', employeeId })}
      onClearAbsence={(employeeId) => dispatch({ type: 'clearAbsence', employeeId, date: selectedDate })}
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
      {dialog?.kind === 'employee' && <EmployeeSheet data={data} employeeId={dialog.employeeId} date={selectedDate} onClose={close} />}

      <Toast notice={notice} repeats={notice?.text === undoLabel} onClose={clearNotice} />
    </>
  )
}
