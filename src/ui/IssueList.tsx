import type { Issue } from '../domain/types'

export function IssueList({ issues, emptyText }: { issues: Issue[]; emptyText?: string }) {
  if (issues.length === 0) {
    return emptyText ? <p className="issue-ok">✓ {emptyText}</p> : null
  }
  return (
    <ul className="issues">
      {issues.map((issue, i) => (
        <li key={i} className={`issue issue-${issue.severity}`}>
          <span className="issue-icon" aria-hidden="true">
            {issue.severity === 'error' ? '⛔' : '⚠'}
          </span>
          <span>
            <span className="sr-only">{issue.severity === 'error' ? 'Estää: ' : 'Varoitus: '}</span>
            {issue.message}
          </span>
        </li>
      ))}
    </ul>
  )
}
