import { useMemo, useState } from 'react'
import type { Command, CommandResult } from '../domain/commands'
import { buildCustomerMessage } from '../domain/customerMessage'
import { getSite } from '../domain/lookup'
import {
  findRescheduleOptions,
  findSplitOption,
  rankSubstitutes,
  type Candidate,
  type Reason,
} from '../domain/substitutes'
import { formatDayMonth, formatRange, formatTime, weekdayLong } from '../domain/time'
import type { ScheduleData, Shift } from '../domain/types'
import { latestStart, openShiftsByUrgency } from '../domain/urgency'
import { requirementsText } from './format'

interface Props {
  data: ScheduleData
  date: string
  dispatch: (command: Command) => CommandResult
}

export function OpenShiftsPanel({ data, date, dispatch }: Props) {
  const open = openShiftsByUrgency(data, date)
  const pending = open.filter((s) => !s.customerNotice).length

  return (
    <>
      <div className="panel-head">
        <h2 id="exceptions-title">Avoimet vuorot – kiireellisin ensin</h2>
        <span className={`pill ${pending > 0 ? 'pill-warn' : 'pill-ok'}`}>{pending} ratkaisematta</span>
      </div>
      {open.length === 0 ? (
        <div className="empty">
          <p>
            <strong>Ei avoimia vuoroja {weekdayLong(date)}na {formatDayMonth(date)}.</strong>
          </p>
          <p className="muted">
            Kun joku ilmoittaa sairastuneensa, valitse hänen riviltään <em>Merkitse poissa</em>. Avautuvat vuorot ilmestyvät tähän
            sijaisehdotuksineen.
          </p>
        </div>
      ) : (
        <ol className="open-list">
          {open.map((shift) => (
            <li key={shift.id}>
              <OpenShiftCard data={data} shift={shift} dispatch={dispatch} />
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Reasons({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="reasons">
      {reasons.map((r, i) => (
        <li key={i} className={r.ok ? 'reason-ok' : 'reason-warn'}>
          <span aria-hidden="true">{r.ok ? '✓' : '⚠'}</span> {r.text}
        </li>
      ))}
    </ul>
  )
}

function Score({ value }: { value: number }) {
  return (
    <span className="score" title="Sopivuuspisteet 0–100">
      <span className="score-bar">
        <span style={{ width: `${value}%` }} />
      </span>
      <span className="score-num">{value}</span>
    </span>
  )
}

function OpenShiftCard({ data, shift, dispatch }: { data: ScheduleData; shift: Shift; dispatch: Props['dispatch'] }) {
  const site = getSite(data, shift.siteId)
  const [showOthers, setShowOthers] = useState(false)
  const [showExcluded, setShowExcluded] = useState(false)
  const [showMessage, setShowMessage] = useState(false)
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const result = useMemo(() => rankSubstitutes(data, shift.id), [data, shift.id])
  const noDirect = result.candidates.length === 0
  const reschedule = useMemo(() => (noDirect ? findRescheduleOptions(data, shift.id) : []), [data, shift.id, noDirect])
  const split = useMemo(() => (noDirect ? findSplitOption(data, shift.id) : null), [data, shift.id, noDirect])
  const [top, ...others] = result.candidates
  const deadline = latestStart(data, shift)
  const range = formatRange(shift.start, shift.start + shift.durationMin)

  const accept = (c: Candidate) =>
    dispatch({ type: 'assignSubstitute', shiftId: shift.id, employeeId: c.employeeId, acceptWarnings: c.warnings.length > 0 })

  const notify = () => {
    dispatch({ type: 'markCustomerNotice', shiftId: shift.id, message: buildCustomerMessage(data, shift) })
    setShowMessage(true)
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  return (
    <article className={`open-card${noDirect && !shift.customerNotice ? ' is-critical' : ''}${shift.customerNotice ? ' is-notified' : ''}`} aria-label={`Avoin vuoro: ${site.name} ${range}`}>
      <header className="open-card-head">
        <div>
          <h3>{site.name}</h3>
          <p className="small">
            <strong>{range}</strong> · {site.address} · {requirementsText(site)}
          </p>
          <p className="small muted">
            Ikkuna {formatRange(site.window.start, site.window.end)}: {site.window.label}
            {shift.openReason && <> · Syy: {shift.openReason}</>}
          </p>
        </div>
        <span className={`deadline${noDirect ? ' is-critical' : ''}`} title="Viimeisin aloitusaika, jotta asiakkaan aikaikkuna pitää">
          aloitus viim. {formatTime(deadline)}
        </span>
      </header>

      {shift.customerNotice ? (
        <div className="notice-box">
          <p>
            <span className="badge badge-notified">Asiakkaalle ilmoitettava</span> Viestipohja on valmis. Demossa viestiä ei
            lähetetä mihinkään.
          </p>
          <button type="button" className="btn btn-small" onClick={() => setShowMessage((v) => !v)} aria-expanded={showMessage}>
            {showMessage ? 'Piilota viesti' : 'Näytä viestipohja'}
          </button>
          {showMessage && (
            <div className="message">
              <label className="sr-only" htmlFor={`msg-${shift.id}`}>
                Viestipohja asiakkaalle
              </label>
              <textarea id={`msg-${shift.id}`} readOnly rows={11} value={shift.customerNotice.message} />
              <div className="row-actions">
                <button type="button" className="btn btn-small" onClick={() => void copy(shift.customerNotice!.message)}>
                  Kopioi leikepöydälle
                </button>
                {copied === 'ok' && <span className="small text-ok">Kopioitu.</span>}
                {copied === 'fail' && <span className="small text-warn">Kopiointi estetty – valitse teksti käsin.</span>}
              </div>
            </div>
          )}
          {top && (
            <p className="small">
              Tilanne muuttui: {top.employeeName} ehtisi nyt.{' '}
              <button type="button" className="link" onClick={() => accept(top)}>
                Anna vuoro hänelle
              </button>
            </p>
          )}
        </div>
      ) : top ? (
        <div className="suggestion">
          <div className="suggestion-head">
            <div>
              <span className="eyebrow">Paras ehdotus</span>
              <strong className="suggestion-name">{top.employeeName}</strong>
            </div>
            <Score value={top.score} />
          </div>
          <Reasons reasons={top.reasons} />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => accept(top)}
            aria-label={`Hyväksy ${top.employeeName} vuoroon ${site.name}`}
          >
            Hyväksy {top.employeeName.split(' ')[0]}
            {top.warnings.length > 0 && ' (ylityö)'}
          </button>
          {others.length > 0 && (
            <div className="others">
              <button type="button" className="link" onClick={() => setShowOthers((v) => !v)} aria-expanded={showOthers}>
                {showOthers ? 'Piilota muut' : `Muut sopivat (${others.length})`}
              </button>
              {showOthers && (
                <ul className="other-list">
                  {others.map((c) => (
                    <li key={c.employeeId}>
                      <div className="other-head">
                        <strong>{c.employeeName}</strong>
                        <Score value={c.score} />
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => accept(c)}
                          aria-label={`Valitse ${c.employeeName} vuoroon ${site.name}`}
                        >
                          Valitse
                        </button>
                      </div>
                      <Reasons reasons={c.reasons} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="fallbacks">
          <p className="fallback-intro">
            <strong>Kukaan ei sovi suoraan tähän aikaan.</strong> Vaihtoehdot:
          </p>

          <section className="fallback">
            <h4>1. Siirrä myöhemmäksi asiakkaan ikkunan sisällä</h4>
            {reschedule.length === 0 ? (
              <p className="small muted">
                Ei mahdollista – ikkuna päättyy {formatTime(site.window.end)}, eikä kukaan ehdi ennen sitä.
              </p>
            ) : (
              <ul className="option-list">
                {reschedule.map((o) => (
                  <li key={o.employeeId}>
                    <div className="other-head">
                      <strong>
                        {o.employeeName} klo {formatRange(o.start, o.start + shift.durationMin)}
                      </strong>
                      <Score value={o.score} />
                      <button
                        type="button"
                        className="btn btn-small btn-primary"
                        onClick={() =>
                          dispatch({
                            type: 'assignSubstitute',
                            shiftId: shift.id,
                            employeeId: o.employeeId,
                            start: o.start,
                            acceptWarnings: o.warnings.length > 0,
                          })
                        }
                        aria-label={`Siirrä klo ${formatTime(o.start)} ja anna ${o.employeeName}`}
                      >
                        Siirrä ja hyväksy
                      </button>
                    </div>
                    <Reasons reasons={o.reasons.slice(0, 2)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="fallback">
            <h4>2. Jaa kahdelle tekijälle</h4>
            {split ? (
              <div className="other-head">
                <span>
                  {split.mode === 'rinnakkain' ? 'Rinnakkain' : 'Peräkkäin'}:{' '}
                  {split.parts
                    .map((p) => `${p.employeeName} ${formatRange(p.start, p.start + p.durationMin)}`)
                    .join(' + ')}
                </span>
                <button
                  type="button"
                  className="btn btn-small btn-primary"
                  onClick={() =>
                    dispatch({
                      type: 'splitShift',
                      shiftId: shift.id,
                      parts: [split.parts[0], split.parts[1]],
                      acceptWarnings: split.warnings.length > 0,
                    })
                  }
                >
                  Jaa
                </button>
              </div>
            ) : (
              <p className="small muted">Ei mahdollista – kahta vapaata, pätevää tekijää ei löydy ikkunan sisältä.</p>
            )}
          </section>

          <section className="fallback">
            <h4>3. Ilmoita asiakkaalle</h4>
            <p className="small muted">Merkitsee vuoron asiakkaalle ilmoitettavaksi ja luo valmiin viestipohjan.</p>
            <button type="button" className="btn btn-small" onClick={notify}>
              Merkitse asiakkaalle ilmoitettavaksi
            </button>
          </section>
        </div>
      )}

      {!shift.customerNotice && result.excluded.length > 0 && (
        <div className="excluded">
          <button type="button" className="link small" onClick={() => setShowExcluded((v) => !v)} aria-expanded={showExcluded}>
            {showExcluded ? 'Piilota' : `Miksi muut eivät käy? (${result.excluded.length})`}
          </button>
          {showExcluded && (
            <ul className="excluded-list small">
              {result.excluded.map((x) => (
                <li key={x.employeeId}>
                  <strong>{x.employeeName}:</strong> {x.blockers.map((b) => b.message).join(' ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  )
}
