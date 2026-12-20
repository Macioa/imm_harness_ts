// Init: clear the run, save the prompt, and (if enabled) have the model reduce it in a context of its own.

import { clearRun, savePrompt, saveReducedPrompt } from '../model/run.js'
import { humanMessage } from '../view/messages.js'
import { callModel } from './call/callModel.js'
import type { CallState } from './call/decide.js'
import type { RunEnv } from './env.js'

export async function initPrompt(prompt: string, env: RunEnv, call: CallState): Promise<{ content: string; call: CallState }> {
  env.store.update(clearRun())
  env.store.update(savePrompt(prompt))
  if (!env.settings.reducePrompt) return { content: prompt, call }
  const { reply, call: next } = await callModel({ messages: [humanMessage(env.prompts.reduce(prompt))] }, env, call)
  env.store.update(saveReducedPrompt(reply.text))
  return { content: reply.text, call: next }
}
