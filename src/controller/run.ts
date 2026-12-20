// One harness run: init the prompt, run the loop from a fresh context with the memory, save the exchange.
// A stopped or failed run saves nothing.

import { saveExchange } from '../model/memory.js'
import { freshContext } from '../view/messages.js'
import { INITIAL_CALL_STATE } from './call/decide.js'
import type { RunEnv } from './env.js'
import { failureOf, failureReason, handleFailure } from './failure.js'
import { toolLoop } from './loop.js'
import { initPrompt } from './prompt.js'

export async function runHarness(prompt: string, env: RunEnv): Promise<string> {
  try {
    const { memory } = env.store.get()
    const { content, call } = await initPrompt(prompt, env, INITIAL_CALL_STATE)
    const reply = await toolLoop({ context: freshContext(env.prompts.system, memory, content), calls: 0, call }, env)
    env.events.onComplete({ prompt, reply, state: env.store.get() })
    if (reply.trim()) env.store.update(saveExchange({ prompt, response: reply }, env.settings.memoryLimit))
    else env.events.onUndelivered({ prompt, reason: 'empty_reply' })
    return reply
  } catch (error) {
    const failure = failureOf(error, env.failures)
    if (!env.signal.aborted) env.events.onUndelivered({ prompt, reason: failureReason(failure), error })
    return handleFailure(error, failure, env)
  }
}
