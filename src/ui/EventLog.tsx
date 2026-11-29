import type { LogEntry } from '../domain/types'

function formatStamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const hh = d.getHours()
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getDate()}.${d.getMonth() + 1}. klo ${hh}.${mm}`
}

export function EventLog({ log }: { log: LogEntry[] }) {
  return (
    <>
      <div className="panel-head">
        <h2 id="log-title">Tapahtumaloki</h2>
        <span className="muted">{log.length} merkintää</span>
      </div>
      {log.length === 0 ? (
        <p className="muted empty">Ei vielä muutoksia. Kaikki muutokset (kuka, mitä, milloin) kirjautuvat tähän.</p>
      ) : (
        <ol className="log" aria-label="Tapahtumat uusin ensin">
          {[...log].reverse().map((entry) => (
            <li key={entry.id} className={entry.message.startsWith('Kumottu') ? 'log-undo' : undefined}>
              <div className="log-meta">
                <time dateTime={entry.at}>{formatStamp(entry.at)}</time> · {entry.actor}
              </div>
              <div className="log-msg">{entry.message}</div>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
