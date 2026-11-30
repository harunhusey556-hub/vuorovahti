import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, [href], [tabindex]:not([tabindex="-1"])'

export function Modal({ title, onClose, children, footer }: Props) {
  const titleId = useId()
  const backdrop = useRef<HTMLDivElement>(null)
  // Ref, jotta vanhemman uudelleenrenderöinti ei aja efektiä uudelleen ja siirrä fokusta kesken muokkauksen.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = backdrop.current!
    const background = [...document.body.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== root && !el.matches('[aria-live]'),
    )
    background.forEach((el) => (el.inert = true))
    root.querySelector<HTMLElement>('input, select, textarea, button:not(.modal-close)')?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
      if (e.key !== 'Tab') return
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const [first, last] = [items[0], items.at(-1)]
      const edge = e.shiftKey ? first : last
      if (document.activeElement === edge || !root.contains(document.activeElement)) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      background.forEach((el) => (el.inert = false))
      previous?.focus?.()
    }
  }, [])

  return createPortal(
    <div
      className="modal-backdrop"
      ref={backdrop}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return
        // Ilman tätä painallus siirtäisi kohdistuksen pois sieltä, minne sulkeminen sen palauttaa.
        e.preventDefault()
        onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Sulje">
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
