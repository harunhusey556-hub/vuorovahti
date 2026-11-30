import { useEffect } from 'react'
import type { Notice } from '../app/useSchedule'

export function Toast({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(onClose, 7000)
    return () => window.clearTimeout(timer)
  }, [notice, onClose])

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {notice && (
        <div className={`toast toast-${notice.kind}`} key={notice.id}>
          <span>{notice.text}</span>
          <button type="button" className="toast-close" onClick={onClose} aria-label="Sulje ilmoitus">
            ×
          </button>
        </div>
      )}
    </div>
  )
}
