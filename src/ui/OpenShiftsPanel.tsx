import { useMemo, useState, type ReactNode } from 'react'
import type { Dispatch } from '../app/useSchedule'
import { buildCustomerMessage } from '../domain/customerMessage'
import { getSite, latestStart, openShiftsByUrgency, shiftRange } from '../domain/schedule'
import { findRescheduleOptions, findSplitOption, rankSubstitutes, type Reason } from '../domain/substitutes'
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

export function OpenShiftsPanel({ data, date, dispatch }: { data: ScheduleData; date: string; dispatch: Dispatch }) {
  return (
    <ol className="queue" aria-label="Avoimet vuorot – kiireellisin ensin">
      {openShiftsByUrgency(data, date).map((shift) => (
        <li key={shift.id} id={`paatos-${shift.id}`}>
          <OpenShift data={data} shift={shift} dispatch={dispatch} />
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

function Way({ ok, title, children }: { ok: boolean; title: string; children: ReactNode }) {
  return (
    <li className={ok ? 'is-ok' : undefined}>
      <Icon name={ok ? 'check' : 'cross'} />
      <b>{title}</b>
      <span>{children}</span>
    </li>
  )
}

function OpenShift({ data, shift, dispatch }: { data: ScheduleData; shift: Shift; dispatch: Dispatch }) {
  const site = getSite(data, shift.siteId)
  const notice = shift.customerNotice
  const [panel, setPanel] = useState<Panel>(null)
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const result = useMemo(() => rankSubstitutes(data, shift.id), [data, shift.id])
  const [top, ...others] = result.candidates
  const reschedule = useMemo(() => (top ? [] : findRescheduleOptions(data, shift.id)), [data, shift.id, top])
  const split = useMemo(() => (top ? null : findSplitOption(data, shift.id)), [data, shift.id, top])
  const range = shiftRange(shift)
  const toggle = (p: Panel) => setPanel((cur) => (cur === p ? null : p))

  const assign = (option: Option) =>
    dispatch({
      type: 'assignSubstitute',
      shiftId: shift.id,
      employeeId: option.employeeId,
      start: option.start,
      acceptWarnings: option.warnings.length > 0,
    })

  const notify = () => {
    dispatch({ type: 'markCustomerNotice', shiftId: shift.id, message: buildCustomerMessage(data, shift) })
    setPanel('message')
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  const optionLabel = (o: Option) => (o.start === undefined ? o.employeeName : `${o.employeeName} klo ${formatRange(o.start, o.start + shift.durationMin)}`)
  const pick: Option | undefined = top ?? reschedule[0]
  const alternatives: Option[] = top ? others : reschedule.slice(1)
  const splitAction = split && (
    <button
      type="button"
      className={pick ? 'link' : 'btn btn-primary'}
      onClick={() => dispatch({ type: 'splitShift', shiftId: shift.id, parts: split.parts, acceptWarnings: split.warnings.length > 0 })}
    >
      Jaa kahdelle
    </button>
  )
  const notifyAction = (
    <button type="button" className={pick || split ? 'link' : 'btn btn-primary'} onClick={notify}>
      {pick || split ? 'Ilmoita asiakkaalle' : 'Merkitse asiakkaalle ilmoitettavaksi'}
    </button>
  )

  return (
    <article className={`q${notice ? ' is-notified' : ''}`} aria-label={`Avoin vuoro: ${site.name} ${range}`}>
      <div className="when" title="Viimeisin aloitusaika, jotta asiakkaan aikaikkuna pitää">
        <small>Aloita viim.</small>
        <b className={!top && !notice ? 'red' : undefined}>{formatTime(latestStart(data, shift))}</b>
      </div>
      <div>
        <h2>{site.name}</h2>
        <p className="meta">
          {range} · {requirementsText(site)} · ikkuna {formatRange(site.window.start, site.window.end)}
        </p>

        {notice ? (
          <>
            <p className="notified">
              <b>Asiakkaalle ilmoitettava.</b> Viestipohja on valmis; demossa sitä ei lähetetä mihinkään.
            </p>
            {top && (
              <p className="notified">
                Tilanne muuttui: {top.employeeName} ehtisi nyt.
              </p>
            )}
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
          </>
        ) : (
          <>
            {pick && (
              <>
                <p className="pick">
                  <b>{top ? pick.employeeName : `Siirrä ${formatTime(pick.start!)}: ${pick.employeeName}`}</b>
                  <span className="score" title="Sopivuuspisteet 0–100">
                    {pick.score} / 100
                  </span>
                  <span>{top ? 'paras ehdotus' : `klo ${formatTime(shift.start)} ei sovi kukaan`}</span>
                </p>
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
                  aria-label={
                    top
                      ? `Hyväksy ${pick.employeeName} vuoroon ${site.name}`
                      : `Siirrä klo ${formatTime(pick.start!)} ja anna ${pick.employeeName}`
                  }
                >
                  <Icon name="check" />
                  {top ? `Hyväksy ${firstName(pick.employeeName)}` : 'Siirrä ja hyväksy'}
                  {pick.warnings.length > 0 && ' (ylityö)'}
                </button>
              )}
              {!top && splitAction}
              {!top && notifyAction}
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
          </>
        )}

        {panel === 'others' && !notice && (
          <ul className="others">
            {alternatives.map((o) => (
              <li key={o.employeeId}>
                <p className="pick">
                  <b>{optionLabel(o)}</b>
                  <span className="score">{o.score}</span>
                  <button type="button" className="btn" onClick={() => assign(o)} aria-label={`Valitse ${optionLabel(o)} vuoroon ${site.name}`}>
                    Valitse
                  </button>
                </p>
                <Reasons reasons={o.reasons} />
              </li>
            ))}
          </ul>
        )}
        {panel === 'excluded' && !notice && (
          <ul className="excluded">
            {result.excluded.map((x) => (
              <li key={x.employeeId}>
                <b>{x.employeeName}:</b> {x.blockers.map((b) => b.message).join(' ')}
              </li>
            ))}
          </ul>
        )}
        {panel === 'message' && notice && (
          <div className="message">
            <label className="sr-only" htmlFor={`msg-${shift.id}`}>
              Viestipohja asiakkaalle
            </label>
            <textarea id={`msg-${shift.id}`} readOnly rows={11} value={notice.message} />
            <div className="acts">
              <button type="button" className="btn" onClick={() => void copy(notice.message)}>
                Kopioi leikepöydälle
              </button>
              {copied === 'ok' && <span className="muted">Kopioitu.</span>}
              {copied === 'fail' && <span className="amber">Kopiointi estetty, valitse teksti käsin.</span>}
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
