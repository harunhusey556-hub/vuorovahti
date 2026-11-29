import { useEffect } from 'react'
import type { Notice } from '../app/useSchedule'

interface Props {
  notice: Notice | null
  onUndo?: () => void
  onClose: () => void
}

export function Toast({ notice, onUndo, onClose }: Props) {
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
          {notice.kind === 'success' && onUndo && !notice.text.startsWith('Kumottu') && (
            <button type="button" className="btn btn-small btn-inverse" onClick={onUndo}>
              Kumoa
            </button>
          )}
          <button type="button" className="toast-close" onClick={onClose} aria-label="Sulje ilmoitus">
            ×
          </button>
        </div>
      )}
    </div>
  )
}
