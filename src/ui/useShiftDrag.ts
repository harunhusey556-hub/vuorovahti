import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { Shift } from '../domain/types'

const SNAP_MIN = 15
const HOLD_MS = 350
const SLOP_PX = 6

export interface DragTarget {
  shiftId: string
  employeeId: string
  start: number
}

// Vedon alkuaika minuutteina akselin alusta: 15 minuutin tarkkuudella ja niin, että vuoro mahtuu akselille.
export function dropStart(offsetPx: number, trackPx: number, span: number, duration: number): number {
  const snapped = Math.round(((offsetPx / trackPx) * span) / SNAP_MIN) * SNAP_MIN
  return Math.min(Math.max(snapped, 0), span - duration)
}

interface Pending {
  shift: Shift
  x0: number
  y0: number
  grabPx: number
  touch: boolean
  active: boolean
  timer?: number
}

interface Options {
  dayStart: number
  span: number
  onDrop: (target: DragTarget) => void
}

// Hiirellä veto alkaa liikkeestä, kosketuksella pitkästä painalluksesta, jotta sivua voi yhä vierittää.
export function useShiftDrag({ dayStart, span, onDrop }: Options) {
  const [target, setTarget] = useState<DragTarget | null>(null)
  const pending = useRef<Pending | null>(null)
  const latest = useRef<DragTarget | null>(null)
  const suppressClick = useRef(false)

  const finish = useCallback(() => {
    window.clearTimeout(pending.current?.timer)
    pending.current = null
    latest.current = null
    setTarget(null)
  }, [])

  const locate = (x: number, y: number) => {
    const p = pending.current!
    const row = document.elementsFromPoint(x, y).find((el) => el instanceof HTMLElement && el.dataset.row) as HTMLElement | undefined
    const track = row?.querySelector('.track')
    if (!row || !track) return
    // Vieritettävällä aikajanalla veto reunaan vierittää näkymää.
    const scroller = row.closest<HTMLElement>('.board-scroll')
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      const view = scroller.getBoundingClientRect()
      // Jäädytetty nimisarake peittää vasemman reunan, joten raja alkaa sen oikealta puolelta.
      const edge = view.left + (row.querySelector<HTMLElement>('.who')?.offsetWidth ?? 0)
      if (x > view.right - 40) scroller.scrollLeft += 16
      else if (x < edge + 40) scroller.scrollLeft -= 16
      // Nimisarakkeen päällä vuoro ei siirry sen alle piiloon jääneisiin aikoihin.
      x = Math.max(x, edge)
    }
    const rect = track.getBoundingClientRect()
    const next = {
      shiftId: p.shift.id,
      employeeId: row.dataset.row!,
      start: dayStart + dropStart(x - rect.left - p.grabPx, rect.width, span, p.shift.durationMin),
    }
    const prev = latest.current
    if (prev && prev.employeeId === next.employeeId && prev.start === next.start) return
    latest.current = next
    setTarget(next)
  }

  // Escillä peruttu veto: painalluksen vapautus ei saa avata vuoron ikkunaa.
  const swallowReleaseClick = useCallback(() => {
    suppressClick.current = true
    const release = () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.setTimeout(() => (suppressClick.current = false))
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }, [])

  const activate = (x: number, y: number) => {
    pending.current!.active = true
    navigator.vibrate?.(10)
    locate(x, y)
  }

  useEffect(() => {
    // Aktiivinen kosketusveto ei saa vierittää sivua.
    const blockScroll = (e: TouchEvent) => {
      if (pending.current?.active) e.preventDefault()
    }
    const cancelOnEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !pending.current?.active) return
      swallowReleaseClick()
      finish()
    }
    document.addEventListener('touchmove', blockScroll, { passive: false })
    document.addEventListener('keydown', cancelOnEscape)
    return () => {
      document.removeEventListener('touchmove', blockScroll)
      document.removeEventListener('keydown', cancelOnEscape)
    }
  }, [finish, swallowReleaseClick])

  const handlers = (shift: Shift) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      const rect = e.currentTarget.getBoundingClientRect()
      const touch = e.pointerType !== 'mouse'
      const { clientX: x, clientY: y } = e
      pending.current = { shift, x0: x, y0: y, grabPx: x - rect.left, touch, active: false }
      if (touch) pending.current.timer = window.setTimeout(() => activate(x, y), HOLD_MS)
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const p = pending.current
      if (!p) return
      if (p.active) return locate(e.clientX, e.clientY)
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) <= SLOP_PX) return
      if (p.touch) finish()
      else activate(e.clientX, e.clientY)
    },
    onPointerUp: () => {
      const p = pending.current
      const drop = latest.current
      if (p?.active) {
        suppressClick.current = true
        window.setTimeout(() => (suppressClick.current = false))
        if (drop && (drop.employeeId !== (p.shift.employeeId ?? p.shift.openedFrom) || drop.start !== p.shift.start)) onDrop(drop)
      }
      finish()
    },
    onPointerCancel: finish,
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      if (pending.current?.touch) e.preventDefault()
    },
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (suppressClick.current) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
  })

  return { target, handlers }
}
