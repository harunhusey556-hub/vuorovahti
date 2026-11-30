import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Notice } from '../app/useSchedule'

// Puhelimella kumoa-palkki näyttää jo saman tekstin, joten sama ilmoitus piilotetaan siellä (repeats).
export function Toast({ notice, repeats, onClose }: { notice: Notice | null; repeats: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(onClose, 7000)
    return () => window.clearTimeout(timer)
  }, [notice, onClose])

  // Portaali bodyyn, jotta ilmoitus kuuluu myös avoimen dialogin aikana.
  return createPortal(
    <div className="toast-region" role="status" aria-live="polite">
      {notice && (
        <div className={`toast toast-${notice.kind}${repeats ? ' is-repeat' : ''}`} key={notice.id}>
          <span>{notice.text}</span>
          <button type="button" className="toast-close" onClick={onClose} aria-label="Sulje ilmoitus">
            ×
          </button>
        </div>
      )}
    </div>,
    document.body,
  )
}
