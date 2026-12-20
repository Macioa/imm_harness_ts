// The Store port's default: an in-memory store. Any store (Redux, Zustand, a signal) fits by implementing Store.

import type { HarnessState, Store } from '../types/state.js'
import type { Reducer } from './reducer.js'
import { EMPTY_RUN } from './run.js'

export const INITIAL_STATE: HarnessState = { run: EMPTY_RUN, memory: [], modelCalls: [], networkErrors: [], useBackup: false }

export function memoryStore<S = HarnessState>(initial: S = INITIAL_STATE as S): Store<S> {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    update: reducer => {
      const next = reducer(state)
      if (next === state) return
      state = next
      listeners.forEach(listener => listener())
    },
    subscribe: listener => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }
  }
}

export const setBackup = (useBackup: boolean): Reducer<HarnessState> => state =>
  state.useBackup === useBackup ? state : { ...state, useBackup }
