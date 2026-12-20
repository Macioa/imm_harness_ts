// Default prompts: generic, overridable one by one.

import type { Prompts } from '../types/config.js'

export const DEFAULT_PROMPTS: Prompts = {
  system: 'You are a helpful assistant. Use the tools to answer, then call finish_and_reply with your answer.',
  finalReply: 'Write your final reply to the user now, as plain text.',
  noToolCall: 'Call one of the tools.',
  noAppropriateTool: 'No tool fits. Try another approach, or call no_appropriate_tool again to answer with what you have.',
  noUsableReply: 'No usable reply could be written.',
  offTopicReply: "That's not something I can help with.",
  duplicateCall: key => `${key} already succeeded; its result is above. Do not call it again.`,
  unknownTool: name => `unknown tool: ${name}`,
  selectKeys: keys => `Choose which of these state keys to load back into a cleared context:\n${keys.join('\n')}`,
  reduce: prompt => `Rewrite this request in the fewest plain words, keeping its meaning:\n${prompt}`,
  tools: {
    finish: 'Ends the turn. Pass the final reply to the user as `reply`.',
    no_appropriate_tool: 'Call when no tool fits the request.',
    off_topic: 'Call when the request is outside what you are for.',
    reset_context: 'Clears the context; you then choose which saved state to load back.',
    select_keys: 'Choose the state keys to load.'
  },
  args: { reply: 'The final reply to the user.', keys: 'The keys to load.' }
}

export const resolvePrompts = (overrides: Partial<Prompts> = {}): Prompts => ({
  ...DEFAULT_PROMPTS,
  ...overrides,
  tools: { ...DEFAULT_PROMPTS.tools, ...overrides.tools },
  args: { ...DEFAULT_PROMPTS.args, ...overrides.args }
})
