import type { LogEntry } from '../domain/types'
import { Icon } from './Icon'

function stamp(iso: string): { time: string; day: string } {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { time: '', day: iso }
  return { time: `${d.getHours()}.${String(d.getMinutes()).padStart(2, '0')}`, day: `${d.getDate()}.${d.getMonth() + 1}.` }
}

interface Props {
  log: LogEntry[]
  undoLabel: string | undefined
  onUndo: () => void
}

export function EventLog({ log, undoLabel, onUndo }: Props) {
  return (
    <section className="log" aria-labelledby="log-title">
      <div className="side-head">
        <h2 id="log-title">Tapahtumaloki</h2>
        {undoLabel && (
          <div className="undo-bar">
            <span>{undoLabel}</span>
            <button type="button" className="link" onClick={onUndo} title={undoLabel}>
              <Icon name="undo" />
              Kumoa
            </button>
          </div>
        )}
      </div>
      {log.length === 0 ? (
        <p className="muted small">Ei vielä muutoksia. Jokainen muutos kirjautuu tähän: kuka, mitä ja milloin.</p>
      ) : (
        <ol aria-label="Tapahtumat uusin ensin">
          {[...log].reverse().map((entry) => {
            const { time, day } = stamp(entry.at)
            return (
              <li key={entry.id} className={entry.message.startsWith('Kumottu') ? 'is-undo' : undefined}>
                <time dateTime={entry.at}>{time}</time>
                <div>
                  <p>{entry.message}</p>
                  <p className="muted">
                    {entry.actor} · {day}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
