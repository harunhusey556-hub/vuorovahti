import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { absenceWhen, exceedsContract, getEmployee, getShift, getSite, shiftRange, shiftsOn, weeklyHours } from '../domain/schedule'
import { formatHours, formatRange, formatTime } from '../domain/time'
import type { Employee, ScheduleData, Shift } from '../domain/types'
import { hasErrors, isOverridable, validateShift } from '../domain/validation'
import { firstFitting, nameLines } from './blockText'
import { capitalize } from './format'
import { useShiftDrag, type DragTarget } from './useShiftDrag'

interface Props {
  data: ScheduleData
  date: string
  nowMin: number | undefined
  canEdit: boolean
  highlight: string[]
  highlightEmployees: string[]
  onShiftClick: (shiftId: string) => void
  onMoveShift: (target: DragTarget) => void
  onEmployeeClick: (employeeId: string) => void
}

function useWidth(ref: RefObject<HTMLDivElement | null>) {
  const [width, setWidth] = useState(0)
  // Ensimmäinen leveys luetaan ennen piirtoa: ResizeObserver voi viipyä, ja lohkot näkyisivät tyhjinä.
  useLayoutEffect(() => {
    setWidth(ref.current!.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [ref])
  return width
}

// Näppäimistöllä valittu vuoro vieritetään kokonaan näkyviin jäädytetyn sarakkeen viereen.
function revealFocused({ target, currentTarget }: FocusEvent<HTMLDivElement>) {
  if (!target.classList.contains('blk') || !target.matches(':focus-visible')) return
  const block = target.getBoundingClientRect()
  const view = currentTarget.getBoundingClientRect()
  const left = view.left + (currentTarget.querySelector<HTMLElement>('.corner')?.offsetWidth ?? 0) + 4
  const right = view.right - 4
  if (block.left < left) currentTarget.scrollLeft -= left - block.left
  else if (block.right > right) currentTarget.scrollLeft += Math.min(block.right - right, block.left - left)
}

// Lohkojen tekstit mitataan uudelleen, kun Inter on latautunut.
function useFontsReady() {
  const [, setReady] = useState(false)
  useEffect(() => {
    void document.fonts?.ready.then(() => setReady(true))
  }, [])
}

// Jäädytetty nimisarake peittää vierittimen vasemman reunan; aikajana näkyy sen oikealla puolella.
function timelineView(el: HTMLElement) {
  const frozen = el.querySelector<HTMLElement>('.corner')?.offsetWidth ?? 0
  return { total: el.scrollWidth - frozen, visible: el.clientWidth - frozen }
}

export function ScheduleBoard({ data, date, nowMin, canEdit, highlight, highlightEmployees, onShiftClick, onMoveShift, onEmployeeClick }: Props) {
  const hoursRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const trackWidth = useWidth(hoursRef)
  const boxWidth = useWidth(scrollRef)
  useFontsReady()
  // Asiakkaiden aikaikkunat rajaavat vuorot, joten akseli kattaa kaikki vuorot.
  const dayStart = Math.floor(Math.min(...data.sites.map((s) => s.window.start)) / 60) * 60
  const dayEnd = Math.ceil(Math.max(...data.sites.map((s) => s.window.end)) / 60) * 60
  const span = dayEnd - dayStart
  const pct = (min: number) => `${(min / span) * 100}%`
  const hours = Array.from({ length: span / 60 }, (_, i) => dayStart / 60 + i)
  const dayShifts = shiftsOn(data, date)
  const rowOf = (s: Shift) => s.employeeId ?? s.openedFrom ?? null
  const open = dayShifts.filter((s) => rowOf(s) === null)
  const showNow = nowMin !== undefined && nowMin > dayStart && nowMin < dayEnd
  const nowLine = showNow && <i className="now" style={{ left: pct(nowMin - dayStart) }} />
  const { target, handlers } = useShiftDrag({ dayStart, span, onDrop: onMoveShift })
  // Kapealla näytöllä aikajana vierii sivuttain; aloitetaan nykyhetken kohdalta.
  const scrollToNow = useEffectEvent(() => {
    const el = scrollRef.current
    if (!el || nowMin === undefined || el.scrollWidth <= el.clientWidth) return
    const { total, visible } = timelineView(el)
    el.scrollLeft = ((nowMin - dayStart) / span) * total - visible / 4
  })
  useEffect(() => scrollToNow(), [date])

  // Mobiiliselaimet piilottavat vierityspalkin, joten näytetään oma: missä kohtaa päivää ollaan.
  const [view, setView] = useState({ start: 0, size: 1 })
  const measureView = () => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollWidth <= el.clientWidth) return setView({ start: 0, size: 1 })
    const { total, visible } = timelineView(el)
    setView({ start: el.scrollLeft / total, size: visible / total })
  }
  useEffect(measureView, [trackWidth, boxWidth])
  const scrubTo = (e: PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || (e.type === 'pointermove' && !e.currentTarget.hasPointerCapture(e.pointerId))) return
    const rect = e.currentTarget.getBoundingClientRect()
    const { total, visible } = timelineView(el)
    el.scrollLeft = ((e.clientX - rect.left) / rect.width) * total - visible / 2
  }
  const dragged = target && getShift(data, target.shiftId)
  const draft = dragged && { ...dragged, employeeId: target.employeeId, start: target.start }
  const draftIssues = draft ? validateShift(data, draft) : []
  const draftState = hasErrors(draftIssues) ? 'error' : draftIssues.length > 0 ? 'warn' : 'ok'
  // Ehdoton syy (päällekkäisyys, poissaolo) ensin: siitä ei kysytä vahvistusta, vaan siirto estyy.
  const draftReason = (draftIssues.find((i) => !isOverridable(i)) ?? draftIssues[0])?.message
  const ghost = draft && (
    <div
      className={`blk blk-ghost is-${draftState}`}
      style={{ left: pct(draft.start - dayStart), width: pct(draft.durationMin) }}
      aria-hidden="true"
    >
      {firstFitting([shiftRange(draft), formatTime(draft.start)], (trackWidth * draft.durationMin) / span)}
    </div>
  )

  const block = (s: Shift) => (
    <ShiftBlock
      key={s.id}
      data={data}
      shift={s}
      left={pct(s.start - dayStart)}
      width={pct(s.durationMin)}
      px={(trackWidth * s.durationMin) / span}
      highlighted={highlight.includes(s.id)}
      dragging={target?.shiftId === s.id}
      drag={canEdit && s.status !== 'done' ? handlers(s) : undefined}
      onClick={onShiftClick}
    />
  )

  return (
    <section
      className="board"
      aria-labelledby="board-title"
      style={{ '--hour': `${(60 / span) * 100}%`, '--hours': span / 60 } as CSSProperties}
    >
      <div className="side-head">
        <h2 id="board-title">Päivän vuorot</h2>
        <span className="muted small">
          {dayShifts.length} vuoroa
          {canEdit && (
            <>
              {' · '}
              <span className="on-mouse">siirrä vetämällä</span>
              <span className="on-touch">siirrä pitkällä painalluksella</span>
            </>
          )}
        </span>
      </div>
      {view.size < 1 && (
        <div
          className="scrollbar"
          aria-hidden="true"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrubTo(e)
          }}
          onPointerMove={scrubTo}
        >
          <i style={{ left: `${view.start * 100}%`, width: `${view.size * 100}%` }} />
        </div>
      )}
      <div className={`board-scroll${view.start > 0 ? ' is-scrolled' : ''}`} ref={scrollRef} onScroll={measureView} onFocus={revealFocused}>
        <div className="board-grid">
          <div className="axis" aria-hidden="true">
            <div className="corner">Työntekijä</div>
            <div className="hours" ref={hoursRef}>
              {hours.map((h) => (
                <span key={h} style={{ left: pct(h * 60 - dayStart) }}>
                  {h}
                </span>
              ))}
              {showNow && (
                <b
                  className={`now-label${nowMin - dayStart < 45 ? ' at-start' : ''}${dayEnd - nowMin < 45 ? ' at-end' : ''}`}
                  style={{ left: pct(nowMin - dayStart) }}
                >
                  Nyt {formatTime(nowMin)}
                </b>
              )}
            </div>
          </div>
          <div className="rows" role="list" aria-label="Vuorot työntekijöittäin">
            {open.length > 0 && (
              <div className="row is-open" role="listitem" aria-label="Avoimet vuorot">
                <div className="who">
                  Avoimet
                  <small>{open.length} ilman tekijää</small>
                </div>
                <div className="track">
                  {nowLine}
                  {open.map(block)}
                </div>
              </div>
            )}
            {data.employees.map((e) => (
              <EmployeeRow key={e.id} data={data} employee={e} date={date} highlighted={highlightEmployees.includes(e.id)} onEmployeeClick={onEmployeeClick}>
                {nowLine}
                {dayShifts.filter((s) => rowOf(s) === e.id).map(block)}
                {target?.employeeId === e.id && ghost}
              </EmployeeRow>
            ))}
          </div>
        </div>
      </div>
      <div className="key" aria-hidden="true">
        <span><i />Suunniteltu</span>
        <span><i className="k-done" />Valmis</span>
        <span><i className="k-open" />Avoin</span>
        <span><i className="k-warn" />Varoitus</span>
        <span><i className="k-error" />Ristiriita</span>
      </div>
      {draft && (
        <p className={`drag-status is-${draftState}`} role="status">
          <b>
            {getEmployee(data, draft.employeeId).name} {formatRange(draft.start, draft.start + draft.durationMin)}
          </b>
          {draftReason ?? 'Sopii'}
        </p>
      )}
    </section>
  )
}

interface RowProps extends Pick<Props, 'onEmployeeClick'> {
  data: ScheduleData
  employee: Employee
  date: string
  highlighted: boolean
  children: ReactNode
}

function EmployeeRow({ data, employee, date, highlighted, onEmployeeClick, children }: RowProps) {
  const hours = weeklyHours(data, employee.id)
  const over = exceedsContract(hours, employee)
  const absence = data.absences.find((a) => a.employeeId === employee.id && a.date === date)

  return (
    <div
      className={`row${highlighted ? ' is-highlighted' : ''}${absence ? ' is-absent' : ''}`}
      role="listitem"
      aria-label={employee.name}
      data-row={employee.id}
    >
      <div className="who is-person">
        {/* Painikkeen osuma-alue kattaa koko nimisolun (styles.css). */}
        <button
          type="button"
          className="who-name"
          aria-haspopup="dialog"
          aria-describedby={`who-${employee.id}`}
          title="Näytä tiedot ja merkitse poissaolo"
          onClick={() => onEmployeeClick(employee.id)}
        >
          {employee.name}
        </button>
        <span id={`who-${employee.id}`} className="who-state">
          {absence ? (
            <>
              <small className="red">{capitalize(absence.reason === 'sairas' ? 'sairas' : 'poissa')}</small>
              <small className="red">{absenceWhen(absence)}</small>
            </>
          ) : (
            <small className={over ? 'amber' : undefined}>
              {formatHours(hours)} / {formatHours(employee.contractHoursWeek)}
            </small>
          )}
        </span>
        <span className="who-more" aria-hidden="true" />
      </div>
      <div className="track">{children}</div>
    </div>
  )
}

interface ShiftBlockProps {
  data: ScheduleData
  shift: Shift
  left: string
  width: string
  px: number
  highlighted: boolean
  dragging: boolean
  drag: ReturnType<ReturnType<typeof useShiftDrag>['handlers']> | undefined
  onClick: (id: string) => void
}

function ShiftBlock({ data, shift, left, width, px, highlighted, dragging, drag, onClick }: ShiftBlockProps) {
  const site = getSite(data, shift.siteId)
  const issues = shift.status === 'done' ? [] : validateShift(data, shift)
  const error = hasErrors(issues)
  const warn = !error && issues.length > 0
  const kind = shift.status === 'done' ? 'done' : shift.employeeId === null ? 'open' : 'planned'
  const range = shiftRange(shift)
  const state = [
    kind === 'done' && (shift.employeeId ? 'valmis' : shift.openReason?.toLowerCase()),
    kind === 'open' && 'avoin',
    shift.customerNotice && 'asiakkaalle ilmoitettava',
    error && 'ristiriita',
    warn && 'varoitus',
  ].filter(Boolean)
  const label = [`${site.name} ${range}`, ...state].join(', ')
  const name = nameLines(site.name, site.shortName, px)
  const time = firstFitting([range, formatTime(shift.start)], px)
  return (
    <button
      type="button"
      className={`blk blk-${kind}${error ? ' has-error' : ''}${warn ? ' has-warning' : ''}${highlighted ? ' is-highlighted' : ''}${shift.customerNotice ? ' is-notified' : ''}${drag ? ' is-draggable' : ''}${dragging ? ' is-dragging' : ''}`}
      style={{ left, width }}
      {...drag}
      onClick={() => onClick(shift.id)}
      title={label}
      aria-label={label}
    >
      {name.map((line) => (
        <span key={line}>{line}</span>
      ))}
      {time && <small>{time}</small>}
    </button>
  )
}
