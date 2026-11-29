import { useCallback, useEffect, useState } from 'react'
import { applyCommand, type Command, type CommandResult } from '../domain/commands'
import { SUPERVISOR_NAME } from '../domain/customerMessage'
import { createInitialState } from '../domain/seed'
import { loadState, saveState } from './storage'

export type Dispatch = (command: Command) => CommandResult

export interface Notice {
  id: number
  kind: 'success' | 'error'
  text: string
}

export function useSchedule(weekStart: string, today: string) {
  const [state, setState] = useState(() => loadState(weekStart, today))
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => saveState(state), [state])

  const dispatch: Dispatch = useCallback(
    (command) => {
      const result = applyCommand(state, command, { now: new Date().toISOString(), actor: `${SUPERVISOR_NAME} (työnjohtaja)` })
      if (result.ok) setState(result.state)
      // Varoitusten vahvistuspyyntö näytetään dialogissa, ei ilmoituksena.
      if (result.ok || !result.needsConfirmation) {
        setNotice({ id: Date.now(), kind: result.ok ? 'success' : 'error', text: result.message })
      }
      return result
    },
    [state],
  )

  const reset = useCallback(() => {
    setState(createInitialState(weekStart, today))
    setNotice({ id: Date.now(), kind: 'success', text: 'Esimerkkidata palautettu.' })
  }, [weekStart, today])

  return { state, dispatch, reset, notice, clearNotice: () => setNotice(null) }
}
