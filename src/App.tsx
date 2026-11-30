import { useMemo, useState } from 'react'
import { useSchedule } from './app/useSchedule'
import { getEmployee, openShiftsByUrgency, shiftsOn } from './domain/schedule'
import { summarizeDay } from './domain/summary'
import { formatDayMonth, formatTime, toIsoDate, weekStartOf, weekdayLong } from './domain/time'
import type { ScheduleData } from './domain/types'
import { AbsenceDialog } from './ui/AbsenceDialog'
import { DayTabs } from './ui/DayTabs'
import { EventLog } from './ui/EventLog'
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
  | null

function absenceText(data: ScheduleData, date: string): string[] {
  return data.absences
    .filter((a) => a.date === date)
    .map((a) => {
      const what = a.reason === 'sairas' ? 'sairaana' : 'poissa'
      return `${getEmployee(data, a.employeeId).name} on ${what} ${a.fromMin > 0 ? `klo ${formatTime(a.fromMin)} alkaen` : 'koko päivän'}`
    })
}

export default function App() {
  const today = useMemo(() => toIsoDate(new Date()), [])
  const weekStart = weekStartOf(today)
  const { state, dispatch, reset, notice, clearNotice } = useSchedule(weekStart, today)
  const [selectedDate, setSelectedDate] = useState(today)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [focusFilter, setFocusFilter] = useState<Filter | null>(null)
  const data = state.data
  const summary = useMemo(() => summarizeDay(data, selectedDate), [data, selectedDate])
  const isPast = selectedDate < today
  const open = openShiftsByUrgency(data, selectedDate)
  const pending = summary.openShiftIds.length
  const close = () => setDialog(null)

  const showShift = (shiftId: string) => {
    const decision = document.getElementById(`paatos-${shiftId}`)
    if (!decision) return setDialog({ kind: 'shift', shiftId })
    decision.scrollIntoView({ behavior: 'smooth', block: 'start' })
    decision.animate?.([{ backgroundColor: '#fbf1df' }, { backgroundColor: 'transparent' }], 1600)
  }

  const confirmReset = () => {
    if (window.confirm('Palautetaanko esimerkkidata? Kaikki muutokset ja loki poistetaan.')) {
      reset()
      setSelectedDate(today)
      setDialog(null)
    }
  }

  const weekday = weekdayLong(selectedDate)
  const subline = [
    `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${formatDayMonth(selectedDate)}${selectedDate === today ? ' (tänään)' : ''}`,
    ...absenceText(data, selectedDate),
  ].join(' · ')

  const board = (
    <ScheduleBoard
      data={data}
      date={selectedDate}
      isPast={isPast}
      compact={open.length > 0}
      highlight={focusFilter === 'risk' ? summary.atRiskShiftIds : focusFilter === 'open' ? summary.openShiftIds : []}
      highlightEmployees={focusFilter === 'overtime' ? summary.overtime.map((o) => o.employeeId) : []}
      onShiftClick={showShift}
      onMarkAbsent={(employeeId) => setDialog({ kind: 'absence', employeeId })}
    />
  )

  return (
    <div className="app">
      <aside className="rail">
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
        <h1>
          {pending > 0
            ? `${pending} ${pending === 1 ? 'vuoro odottaa' : 'vuoroa odottaa'} päätöstäsi`
            : open.length > 0
              ? 'Avoimet vuorot odottavat asiakasta'
              : 'Kaikki vuorot hoidossa'}
        </h1>
        <p className="sub">{subline}</p>
        <SummaryBar
          data={data}
          summary={summary}
          shiftCount={shiftsOn(data, selectedDate).length}
          active={focusFilter}
          onToggle={(f) => setFocusFilter((cur) => (cur === f ? null : f))}
          onOpenShift={(shiftId) => setDialog({ kind: 'shift', shiftId })}
        />
        {open.length > 0 ? <OpenShiftsPanel data={data} date={selectedDate} dispatch={dispatch} /> : board}
      </main>

      <aside className="side">
        {open.length > 0 && board}
        <EventLog log={state.log} undoLabel={state.undoStack.at(-1)?.label} onUndo={() => dispatch({ type: 'undo' })} />
      </aside>

      {dialog?.kind === 'shift' && data.shifts.some((s) => s.id === dialog.shiftId) && (
        <ShiftDialog data={data} shiftId={dialog.shiftId} dispatch={dispatch} onClose={close} />
      )}
      {dialog?.kind === 'new' && <NewShiftDialog data={data} date={selectedDate} dispatch={dispatch} onClose={close} />}
      {dialog?.kind === 'absence' && (
        <AbsenceDialog data={data} employeeId={dialog.employeeId} date={selectedDate} dispatch={dispatch} onClose={close} />
      )}

      <Toast notice={notice} onClose={clearNotice} />
    </div>
  )
}
