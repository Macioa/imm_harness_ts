// Chat memory: the last `limit` exchanges (prompt and final reply), oldest first.

import type { Exchange, HarnessState } from '../types/state.js'
import { appendBounded, type Reducer } from './reducer.js'

export const saveExchange = (exchange: Exchange, limit: number): Reducer<HarnessState> => state => ({
  ...state,
  memory: limit > 0 ? appendBounded(state.memory, exchange, limit) : []
})
