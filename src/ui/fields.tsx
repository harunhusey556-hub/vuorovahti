import type { Employee, Issue } from '../domain/types'
import { Icon } from './Icon'

export function IssueList({ issues, emptyText }: { issues: Issue[]; emptyText?: string }) {
  if (issues.length === 0) {
    return emptyText ? (
      <p className="issue-ok">
        <Icon name="check" />
        {emptyText}
      </p>
    ) : null
  }
  return (
    <ul>
      {issues.map((issue, i) => (
        <li key={i} className={`issue issue-${issue.severity}`}>
          <Icon name={issue.severity === 'error' ? 'cross' : 'alert'} />
          <span>
            <span className="sr-only">{issue.severity === 'error' ? 'Estää: ' : 'Varoitus: '}</span>
            {issue.message}
          </span>
        </li>
      ))}
    </ul>
  )
}

interface EmployeeSelectProps {
  employees: Employee[]
  value: string
  onChange: (id: string) => void
}

export function EmployeeSelect({ employees, value, onChange }: EmployeeSelectProps) {
  return (
    <label>
      Tekijä
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— avoin (ei tekijää) —</option>
        {employees.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function StartTimeInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Alkaa
      <input type="time" step={300} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function DraftCheck({ issues, validTime }: { issues: Issue[]; validTime: boolean }) {
  return (
    <div className="preview" aria-live="polite">
      <h3 className="section-title">Tarkistus</h3>
      {validTime ? <IssueList issues={issues} emptyText="Ei ristiriitoja." /> : <p className="amber">Anna kellonaika muodossa hh:mm.</p>}
    </div>
  )
}
