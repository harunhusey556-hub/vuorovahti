import { useCallback, useEffect, useState } from 'react'
import { applyCommand, type Command, type CommandResult } from '../domain/commands'
import { SUPERVISOR_NAME } from '../domain/customerMessage'
import { createInitialState } from '../domain/seed'
import type { AppState } from '../domain/types'
import { loadState, saveState } from './storage'

export const ACTOR = `${SUPERVISOR_NAME} (työnjohtaja)`

export interface Notice {
  id: number
  kind: 'success' | 'error'
  text: string
}

/** Ohut React-kääre puhtaan `applyCommand`-funktion ympärille + pysyvyys localStorageen. */
export function useSchedule(weekStart: string, today: string) {
  const [state, setState] = useState<AppState>(() => loadState(weekStart, today))
  const [notice, setNotice] = useState<Notice | null>(null)

  useEffect(() => {
    saveState(state)
  }, [state])

  const dispatch = useCallback(
    (command: Command): CommandResult => {
      const result = applyCommand(state, command, { now: new Date().toISOString(), actor: ACTOR })
      if (result.ok) setState(result.state)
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
