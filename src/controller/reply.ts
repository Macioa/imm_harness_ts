// The final reply, written in a call with tools declared but disabled. An unusable one is asked for again, then
// fails the run.

import type { Context } from '../types/messages.js'
import { humanMessage } from '../view/messages.js'
import { callModel } from './call/callModel.js'
import type { CallState } from './call/decide.js'
import type { RunEnv } from './env.js'

export async function writeFinalReply(context: Context, env: RunEnv, call: CallState, retriesLeft = env.settings.replyRetries): Promise<string> {
  const request = { messages: context, tools: env.registry.specs(), toolChoice: env.settings.finalToolChoice }
  const { reply, call: next } = await callModel(request, env, call)
  const text = env.validateReply(reply.text)
  if (text !== null) return text
  if (retriesLeft <= 0) throw new Error(env.prompts.noUsableReply)
  return writeFinalReply([...context, humanMessage(env.prompts.finalReply)], env, next, retriesLeft - 1)
}
