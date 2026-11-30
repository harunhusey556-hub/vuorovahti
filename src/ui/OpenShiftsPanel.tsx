import { useMemo, useState, type ReactNode } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { buildCustomerMessage } from '../domain/customerMessage'
import { getSite, latestStart, openShiftsByUrgency, shiftRange, shiftsOn } from '../domain/schedule'
import { findRescheduleOptions, findSplitOption, rankSubstitutes, type Reason } from '../domain/substitutes'
import { isOverdue } from '../domain/summary'
import { formatRange, formatTime } from '../domain/time'
import type { Issue, ScheduleData, Shift } from '../domain/types'
import { Icon } from './Icon'
import { firstName, requirementsText } from './format'

interface Option {
  employeeId: string
  employeeName: string
  score: number
  reasons: Reason[]
  warnings: Issue[]
  start?: number
}

type Panel = 'others' | 'excluded' | 'message' | null

interface Props {
  data: ScheduleData
  date: string
  nowMin: number | undefined
  dispatch: Dispatch
}

// Päätetyn kortin painike poistuu, joten fokus siirtyy seuraavan kortin päätoimintoon tai otsikkoon.
function focusNext() {
  requestAnimationFrame(() => (document.querySelector<HTMLElement>('.queue .btn-primary') ?? document.querySelector<HTMLElement>('h1'))?.focus())
}

export function OpenShiftsPanel({ data, date, nowMin, dispatch }: Props) {
  const decide: Dispatch = (command) => {
    const result = dispatch(command)
    if (result.ok && command.type !== 'markCustomerNotice') focusNext()
    return result
  }
  return (
    <ol className="queue" aria-label="Avoimet vuorot – kiireellisin ensin">
      {openShiftsByUrgency(data, date).map((shift) => (
        <li key={shift.id} id={`paatos-${shift.id}`}>
          <OpenShift data={data} shift={shift} overdue={isOverdue(data, shift, nowMin)} dispatch={decide} />
        </li>
      ))}
    </ol>
  )
}

function Reasons({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="reasons">
      {reasons.map((r, i) => (
        <li key={i} className={r.ok ? undefined : 'is-warn'}>
          <Icon name={r.ok ? 'check' : 'alert'} />
          {r.text}
        </li>
      ))}
    </ul>
  )
}

function DayOf({ data, shift, employeeId }: { data: ScheduleData; shift: Shift; employeeId: string }) {
  const others = shiftsOn(data, shift.date).filter((s) => s.employeeId === employeeId)
  const text = others.map((s) => `${shiftRange(s)} ${getSite(data, s.siteId).shortName}`).join(', ')
  return <p className="day-of">{others.length > 0 ? `Muut vuorot: ${text}` : 'Ei muita vuoroja tänä päivänä'}</p>
}

function Way({ ok, title, children }: { ok: boolean; title: string; children: ReactNode }) {
  return (
    <li className={ok ? 'is-ok' : undefined}>
      <Icon name={ok ? 'check' : 'cross'} />
      <b>{title}</b>
      <span>{children}</span>
    </li>
  )
}

function Score({ value, best }: { value: number; best?: boolean }) {
  return (
    <span className="score">
      <span className="sr-only">Sopivuus </span>
      {value} / 100
      {best && <span className="sr-only">, paras ehdotus</span>}
    </span>
  )
}

function OpenShift({ data, shift, overdue, dispatch }: { data: ScheduleData; shift: Shift; overdue: boolean; dispatch: Dispatch }) {
  const site = getSite(data, shift.siteId)
  const notice = shift.customerNotice
  const [panel, setPanel] = useState<Panel>(null)
  const result = useMemo(() => rankSubstitutes(data, shift.id), [data, shift.id])
  const [top, ...others] = result.candidates
  const reschedule = useMemo(() => (top ? [] : findRescheduleOptions(data, shift.id)), [data, shift.id, top])
  const split = useMemo(() => (top ? null : findSplitOption(data, shift.id)), [data, shift.id, top])
  const range = shiftRange(shift)
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p))
  const pick: Option | undefined = top ?? reschedule[0]
  const alternatives: Option[] = top ? others : reschedule.slice(1)
  const optionLabel = (o: Option) => (o.start === undefined ? o.employeeName : `${o.employeeName} klo ${formatRange(o.start, o.start + shift.durationMin)}`)

  const assign = (option: Option) =>
    dispatch({ type: 'assignSubstitute', shiftId: shift.id, employeeId: option.employeeId, start: option.start, acceptWarnings: option.warnings.length > 0 })

  const notify = () => {
    if (dispatch({ type: 'markCustomerNotice', shiftId: shift.id, message: buildCustomerMessage(data, shift) }).ok) setPanel('message')
  }

  return (
    <article className={`q${notice ? ' is-notified' : ''}`} aria-label={`Avoin vuoro: ${site.name} ${range}`}>
      <div className="when" title="Viimeisin aloitusaika, jotta asiakkaan aikaikkuna pitää">
        <small>Aloita viim.</small>
        <b className={(!top && !notice) || overdue ? 'red' : undefined}>{formatTime(latestStart(data, shift))}</b>
        {overdue && <small className="late">Myöhässä</small>}
      </div>
      <div>
        <h2>{site.name}</h2>
        <p className="meta">
          {range} · {requirementsText(site)} · ikkuna {formatRange(site.window.start, site.window.end)}
          <br />
          {site.address} · {site.customer}
        </p>

        {notice ? (
          <>
            <p className="notified">
              <b>Asiakkaalle ilmoitettava.</b> Viestipohja on valmis; demossa sitä ei lähetetä mihinkään.
            </p>
            {top && <p className="notified">Tilanne muuttui: {top.employeeName} ehtisi nyt.</p>}
            <div className="acts">
              {top && (
                <button type="button" className="btn btn-primary" onClick={() => assign(top)}>
                  Anna vuoro: {firstName(top.employeeName)}
                </button>
              )}
              <button type="button" className="link" onClick={() => toggle('message')} aria-expanded={panel === 'message'}>
                {panel === 'message' ? 'Piilota viesti' : 'Näytä viestipohja'}
              </button>
            </div>
            {panel === 'message' && <Message id={`msg-${shift.id}`} text={notice.message} />}
          </>
        ) : (
          <>
            {pick && (
              <>
                <p className="pick">
                  <b>{top ? pick.employeeName : `Siirrä ${formatTime(pick.start!)}: ${pick.employeeName}`}</b>
                  <Score value={pick.score} best={Boolean(top)} />
                  <span aria-hidden={Boolean(top)}>{top ? 'paras ehdotus' : `klo ${formatTime(shift.start)} ei sovi kukaan`}</span>
                </p>
                <DayOf data={data} shift={shift} employeeId={pick.employeeId} />
                <Reasons reasons={pick.reasons} />
              </>
            )}
            {!top && (
              <ul className="ways">
                {!pick && (
                  <Way ok={false} title="Siirrä myöhemmäksi">
                    Ei onnistu: ikkuna päättyy {formatTime(site.window.end)}, eikä kukaan ehdi ennen sitä.
                  </Way>
                )}
                <Way ok={split !== null} title="Jaa kahdelle">
                  {split
                    ? `${split.mode === 'rinnakkain' ? 'Rinnakkain' : 'Peräkkäin'}: ${split.parts.map((p) => `${p.employeeName} ${shiftRange(p)}`).join(' + ')}`
                    : 'Ei onnistu: kahta vapaata, pätevää tekijää ei löydy ikkunan sisältä.'}
                </Way>
                <Way ok title="Ilmoita asiakkaalle">
                  Viestipohja yhteyshenkilölle {site.contactName} luodaan valmiiksi.
                </Way>
              </ul>
            )}
            <div className="acts">
              {pick && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => assign(pick)}
                  aria-label={`${top ? `Hyväksy ${pick.employeeName} vuoroon ${site.name}` : `Siirrä klo ${formatTime(pick.start!)} ja anna ${pick.employeeName}`}${pick.warnings.length > 0 ? ' ylityöstä huolimatta' : ''}`}
                >
                  <Icon name="check" />
                  {top ? `Hyväksy ${firstName(pick.employeeName)}` : 'Siirrä ja hyväksy'}
                  {pick.warnings.length > 0 && ' ylityöstä huolimatta'}
                </button>
              )}
              {!top && split && (
                <button
                  type="button"
                  className={pick ? 'link' : 'btn btn-primary'}
                  onClick={() => dispatch({ type: 'splitShift', shiftId: shift.id, parts: split.parts, acceptWarnings: split.warnings.length > 0 })}
                >
                  Jaa kahdelle
                </button>
              )}
              {!top && (
                <button type="button" className={pick || split ? 'link' : 'btn btn-primary'} onClick={notify}>
                  {pick || split ? 'Ilmoita asiakkaalle' : 'Merkitse asiakkaalle ilmoitettavaksi'}
                </button>
              )}
              {alternatives.length > 0 && (
                <button type="button" className="link" onClick={() => toggle('others')} aria-expanded={panel === 'others'}>
                  Valitse toinen ({alternatives.length})
                </button>
              )}
              {result.excluded.length > 0 && (
                <button type="button" className="link why" onClick={() => toggle('excluded')} aria-expanded={panel === 'excluded'}>
                  Miksi muut eivät käy ({result.excluded.length})
                </button>
              )}
            </div>
            {panel === 'others' && (
              <ul className="others">
                {alternatives.map((o) => (
                  <li key={o.employeeId}>
                    <p className="pick">
                      <b>{optionLabel(o)}</b>
                      <Score value={o.score} />
                      <button type="button" className="btn" onClick={() => assign(o)} aria-label={`Valitse ${optionLabel(o)} vuoroon ${site.name}`}>
                        Valitse
                      </button>
                    </p>
                    <DayOf data={data} shift={shift} employeeId={o.employeeId} />
                    <Reasons reasons={o.reasons} />
                  </li>
                ))}
              </ul>
            )}
            {panel === 'excluded' && (
              <ul className="excluded">
                {result.excluded.map((x) => (
                  <li key={x.employeeId}>
                    <b>{x.employeeName}:</b> {x.blockers.map((b) => b.message).join(' ')}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </article>
  )
}

function Message({ id, text }: { id: string; text: string }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }
  return (
    <div className="message">
      <label className="sr-only" htmlFor={id}>
        Viestipohja asiakkaalle
      </label>
      <textarea id={id} readOnly rows={11} value={text} />
      <div className="acts">
        <button type="button" className="btn" onClick={() => void copy()}>
          Kopioi leikepöydälle
        </button>
        {copied === 'ok' && <span className="muted">Kopioitu.</span>}
        {copied === 'fail' && <span className="amber">Kopiointi estetty, valitse teksti käsin.</span>}
      </div>
    </div>
  )
}
