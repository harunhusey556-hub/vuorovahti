import { useCallback, useEffect, useRef, useState } from 'react'
import { applyCommand, type Command, type CommandResult } from '../domain/commands'
import { SUPERVISOR_NAME } from '../domain/customerMessage'
import { createInitialState } from '../domain/seed'
import type { AppState } from '../domain/types'
import { loadState, saveState } from './storage'
import { demoNow } from './demoClock'

export type Dispatch = (command: Command) => CommandResult

export interface Notice {
  id: number
  kind: 'info' | 'error'
  text: string
}

export function useSchedule(weekStart: string, today: string) {
  const [initial] = useState(() => loadState(weekStart, today))
  const [state, setState] = useState(initial.state)
  const [notice, setNotice] = useState<Notice | null>(initial.notice ? { id: 0, kind: 'info', text: initial.notice } : null)
  // Komennot luetaan refistä, jotta kaksi peräkkäistä komentoa ennen uutta renderöintiä eivät kumoa toisiaan.
  const latest = useRef(state)

  useEffect(() => saveState(state), [state])

  const update = useCallback((next: AppState) => {
    latest.current = next
    setState(next)
  }, [])

  const dispatch: Dispatch = useCallback(
    (command) => {
      const ctx = { now: demoNow().toISOString(), today, actor: `${SUPERVISOR_NAME} (työnjohtaja)` }
      const result = applyCommand(latest.current, command, ctx)
      if (result.ok) update(result.state)
      // Varoitusten vahvistuspyyntö näytetään dialogissa, ei ilmoituksena.
      if (result.ok || !result.needsConfirmation) {
        setNotice({ id: Date.now(), kind: result.ok ? 'info' : 'error', text: result.message })
      }
      return result
    },
    [today, update],
  )

  const reset = useCallback(() => {
    update(createInitialState(weekStart, today))
    setNotice({ id: Date.now(), kind: 'info', text: 'Esimerkkidata palautettu.' })
  }, [weekStart, today, update])

  const clearNotice = useCallback(() => setNotice(null), [])

  return { state, dispatch, reset, notice, clearNotice }
}
