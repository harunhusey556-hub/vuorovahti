import { getShift, getSite } from '../domain/schedule'
import type { DaySummary } from '../domain/summary'
import { formatHours, formatTime, plural } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { firstName } from './format'

export type Filter = 'open' | 'risk' | 'overtime'

interface Props {
  data: ScheduleData
  summary: DaySummary
  shiftCount: number
  active: Filter | null
  onToggle: (f: Filter) => void
  onOpenShift: (shiftId: string) => void
}

export function SummaryBar({ data, summary, shiftCount, active, onToggle, onOpenShift }: Props) {
  const open = summary.openShiftIds.length
  const risk = summary.atRiskShiftIds.length
  const tiles: { key: Filter; value: number; tone: string; label: string; detail: string }[] = [
    {
      key: 'open',
      value: open,
      tone: '',
      label: open === 1 ? 'Avoin vuoro' : 'Avointa vuoroa',
      detail:
        summary.notifiedShiftIds.length > 0
          ? `+ ${plural(summary.notifiedShiftIds.length, 'asiakkaalle ilmoitettava', 'asiakkaalle ilmoitettavaa')}`
          : `${shiftCount} vuorosta tänä päivänä`,
    },
    {
      key: 'risk',
      value: risk,
      tone: risk > 0 ? 'red' : '',
      label: risk === 1 ? 'Ikkuna riskissä' : 'Ikkunaa riskissä',
      detail: risk > 0 ? 'myöhässä, ristiriita tai ei ratkaisua' : 'aikaikkunat kunnossa',
    },
    {
      key: 'overtime',
      value: summary.overtime.length,
      tone: summary.overtime.length > 0 ? 'amber' : '',
      label: 'Ylityöriski',
      detail:
        summary.overtime.length > 0
          ? summary.overtime.map((o) => `${firstName(o.name)} ${formatHours(o.hours)} / ${formatHours(o.contract)}`).join(', ')
          : 'viikon tunnit sopimuksen sisällä',
    },
  ]

  return (
    <section className="stats" aria-label="Päivän yhteenveto">
      <div className="stat-tiles">
        {tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`stat${active === t.key ? ' is-active' : ''}`}
            aria-pressed={active === t.key}
            onClick={() => onToggle(t.key)}
            title="Korosta aikataulussa"
          >
            <b className={t.tone}>{t.value}</b>
            <span>
              {t.label}
              <small>{t.detail}</small>
            </span>
          </button>
        ))}
      </div>
      {active === 'risk' && risk > 0 && (
        <ul className="risk-list">
          {summary.atRiskShiftIds.map((id) => {
            const shift = getShift(data, id)
            const site = getSite(data, shift.siteId)
            return (
              <li key={id}>
                <button type="button" className="link" onClick={() => onOpenShift(id)}>
                  {site.name} klo {formatTime(shift.start)}, ikkuna päättyy {formatTime(site.window.end)}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
