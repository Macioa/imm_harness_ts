// One harness run: init the prompt, run the loop from a fresh context with the memory, have the judges grade the
// reply (answering again while one fails it and has retries), save the exchange. A stopped or failed run saves
// nothing.

import { saveExchange } from '../model/memory.js'
import { freshContext } from '../view/messages.js'
import { INITIAL_CALL_STATE } from './call/decide.js'
import type { RunEnv } from './env.js'
import { failureOf, failureReason, handleFailure } from './failure.js'
import { judgeRun } from './judge.js'
import { sleep } from './call/sleep.js'
import { toolLoop } from './loop.js'
import { initPrompt } from './prompt.js'

async function answer(prompt: string, env: RunEnv) {
  const { memory } = env.store.get()
  const { content, call } = await initPrompt(prompt, env, INITIAL_CALL_STATE)
  return toolLoop({ context: freshContext(env.prompts.system, memory, content), calls: 0, call }, env)
}

// The reply the judges let stand: the first that no awaited judge fails, or the last answer once retries run out.
async function judgedAnswer(prompt: string, env: RunEnv, attempt = 0): Promise<string> {
  const reply = await answer(prompt, env)
  const cooldownMs = await judgeRun({ prompt, reply, state: env.store.get(), attempt }, env)
  if (cooldownMs === undefined) return reply
  if (cooldownMs > 0) await sleep(cooldownMs, env.signal)
  return judgedAnswer(prompt, env, attempt + 1)
}

export async function runHarness(prompt: string, env: RunEnv): Promise<string> {
  try {
    const reply = await judgedAnswer(prompt, env)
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
