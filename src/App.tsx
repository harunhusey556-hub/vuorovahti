import { useMemo, useState } from 'react'
import { useSchedule } from './app/useSchedule'
import { summarizeDay } from './domain/summary'
import { toIsoDate, weekStartOf } from './domain/time'
import { AbsenceDialog } from './ui/AbsenceDialog'
import { DayTabs } from './ui/DayTabs'
import { EventLog } from './ui/EventLog'
import { NewShiftDialog } from './ui/NewShiftDialog'
import { OpenShiftsPanel } from './ui/OpenShiftsPanel'
import { ScheduleBoard } from './ui/ScheduleBoard'
import { ShiftDialog } from './ui/ShiftDialog'
import { SummaryBar } from './ui/SummaryBar'
import { Toast } from './ui/Toast'

type DialogState =
  | { kind: 'shift'; shiftId: string }
  | { kind: 'new' }
  | { kind: 'absence'; employeeId: string }
  | null

export default function App() {
  const today = useMemo(() => toIsoDate(new Date()), [])
  const weekStart = weekStartOf(today)
  const { state, dispatch, reset, notice, clearNotice } = useSchedule(weekStart, today)
  const [selectedDate, setSelectedDate] = useState(today)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [focusFilter, setFocusFilter] = useState<'open' | 'risk' | 'overtime' | null>(null)
  const data = state.data
  const summary = useMemo(() => summarizeDay(data, selectedDate), [data, selectedDate])
  const isPast = selectedDate < today
  const close = () => setDialog(null)

  const confirmReset = () => {
    if (window.confirm('Palautetaanko esimerkkidata? Kaikki muutokset ja loki poistetaan.')) {
      reset()
      setSelectedDate(today)
      setDialog(null)
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">✓</span>
          <div>
            <h1>Vuorovahti</h1>
            <p className="brand-sub">Siivouspalvelu Kuusilahti · työnjohdon päivänäkymä (kuvitteellinen data)</p>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'undo' })}
            disabled={state.undoStack.length === 0}
            title={state.undoStack.at(-1)?.label ?? 'Ei kumottavaa'}
          >
            ↶ Kumoa
          </button>
          <button type="button" className="btn btn-ghost" onClick={confirmReset}>
            Palauta esimerkkidata
          </button>
        </div>
      </header>

      <DayTabs weekStart={data.weekStart} today={today} selected={selectedDate} onSelect={setSelectedDate} data={data} />

      <SummaryBar
        data={data}
        summary={summary}
        active={focusFilter}
        onToggle={(f) => setFocusFilter((cur) => (cur === f ? null : f))}
        onNewShift={() => setDialog({ kind: 'new' })}
        newShiftDisabled={isPast}
        onOpenShift={(shiftId) => setDialog({ kind: 'shift', shiftId })}
      />

      <main className="layout">
        <section className="panel panel-exceptions" aria-labelledby="exceptions-title">
          <OpenShiftsPanel data={data} date={selectedDate} dispatch={dispatch} />
        </section>

        <section className="panel panel-board" aria-labelledby="board-title">
          <ScheduleBoard
            data={data}
            date={selectedDate}
            isPast={isPast}
            highlight={focusFilter === 'risk' ? summary.atRiskShiftIds : focusFilter === 'open' ? summary.openShiftIds : []}
            highlightEmployees={focusFilter === 'overtime' ? summary.overtime.map((o) => o.employeeId) : []}
            onShiftClick={(shiftId) => setDialog({ kind: 'shift', shiftId })}
            onMarkAbsent={(employeeId) => setDialog({ kind: 'absence', employeeId })}
          />
        </section>

        <section className="panel panel-log" aria-labelledby="log-title">
          <EventLog log={state.log} />
        </section>
      </main>

      <footer className="app-footer">
        Demo: kaikki nimet, kohteet ja osoitteet ovat keksittyjä. Tila tallentuu vain tämän selaimen localStorageen.
      </footer>

      {dialog?.kind === 'shift' && data.shifts.some((s) => s.id === dialog.shiftId) && (
        <ShiftDialog data={data} shiftId={dialog.shiftId} dispatch={dispatch} onClose={close} />
      )}
      {dialog?.kind === 'new' && <NewShiftDialog data={data} date={selectedDate} dispatch={dispatch} onClose={close} />}
      {dialog?.kind === 'absence' && (
        <AbsenceDialog data={data} employeeId={dialog.employeeId} date={selectedDate} dispatch={dispatch} onClose={close} />
      )}

      <Toast notice={notice} onUndo={state.undoStack.length > 0 ? () => dispatch({ type: 'undo' }) : undefined} onClose={clearNotice} />
    </div>
  )
}
