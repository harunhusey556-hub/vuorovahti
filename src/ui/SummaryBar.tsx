import { getShift, getSite } from '../domain/schedule'
import type { DaySummary } from '../domain/summary'
import { formatHours, formatTime } from '../domain/time'
import type { ScheduleData } from '../domain/types'
import { firstName } from './format'

export type Filter = 'open' | 'risk' | 'overtime'

interface Props {
  data: ScheduleData
  summary: DaySummary
  active: Filter | null
  onToggle: (f: Filter) => void
  onNewShift: () => void
  newShiftDisabled: boolean
  onOpenShift: (shiftId: string) => void
}

export function SummaryBar({ data, summary, active, onToggle, onNewShift, newShiftDisabled, onOpenShift }: Props) {
  const tiles: { key: Filter; label: string; value: number; tone: string; detail: string }[] = [
    {
      key: 'open',
      label: 'Avoimet vuorot',
      value: summary.openShiftIds.length,
      tone: summary.openShiftIds.length > 0 ? 'warn' : 'ok',
      detail:
        summary.notifiedShiftIds.length > 0
          ? `+ ${summary.notifiedShiftIds.length} asiakkaalle ilmoitettavaa`
          : summary.openShiftIds.length > 0
            ? 'odottaa tekijää'
            : 'kaikilla vuoroilla tekijä',
    },
    {
      key: 'risk',
      label: 'Riskissä olevat aikaikkunat',
      value: summary.atRiskShiftIds.length,
      tone: summary.atRiskShiftIds.length > 0 ? 'danger' : 'ok',
      detail: summary.atRiskShiftIds.length > 0 ? 'ei suoraa ratkaisua tai ristiriita' : 'aikaikkunat kunnossa',
    },
    {
      key: 'overtime',
      label: 'Ylityöriskit (viikko)',
      value: summary.overtime.length,
      tone: summary.overtime.length > 0 ? 'warn' : 'ok',
      detail:
        summary.overtime.length > 0
          ? summary.overtime.map((o) => `${firstName(o.name)} +${formatHours(o.hours - o.contract)}`).join(', ')
          : 'kaikki sopimustuntien sisällä',
    },
  ]

  return (
    <section className="summary" aria-label="Päivän yhteenveto">
      <div className="summary-tiles">
        {tiles.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tile tile-${t.tone}${active === t.key ? ' is-active' : ''}`}
            aria-pressed={active === t.key}
            onClick={() => onToggle(t.key)}
            title="Korosta päivänäkymässä"
          >
            <span className="tile-value">{t.value}</span>
            <span className="tile-label">{t.label}</span>
            <span className="tile-detail">{t.detail}</span>
          </button>
        ))}
      </div>
      {active === 'risk' && summary.atRiskShiftIds.length > 0 && (
        <ul className="risk-list">
          {summary.atRiskShiftIds.map((id) => {
            const shift = getShift(data, id)
            const site = getSite(data, shift.siteId)
            return (
              <li key={id}>
                <button type="button" className="link" onClick={() => onOpenShift(id)}>
                  {site.name} klo {formatTime(shift.start)} – ikkuna päättyy {formatTime(site.window.end)}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <button
        type="button"
        className="btn btn-primary summary-new"
        onClick={onNewShift}
        disabled={newShiftDisabled}
        title={newShiftDisabled ? 'Mennyttä päivää ei voi suunnitella' : undefined}
      >
        + Uusi vuoro
      </button>
    </section>
  )
}
