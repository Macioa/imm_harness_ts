// The wire format of a model call. Messages follow LangChain's stored shape ({ type, data }) so a provider's own
// messages (and any signatures they carry) round-trip intact, without the core depending on LangChain.

export type MessageType = 'system' | 'human' | 'ai' | 'tool'

export type Message = { readonly type: MessageType | (string & {}); readonly data: Readonly<Record<string, unknown>> }

// The messages sent on the next model call.
export type Context = readonly Message[]

export type ToolCall = { readonly id: string; readonly name: string; readonly args: Readonly<Record<string, unknown>> }

// any: the model must call a tool. auto: it may. none: tools are declared but disabled.
export type ToolChoice = 'any' | 'auto' | 'none'

export type ToolSpec = {
  readonly type: 'function'
  readonly function: { readonly name: string; readonly description: string; readonly parameters: unknown }
}

export type ModelRequest = { readonly messages: Context; readonly tools?: readonly ToolSpec[]; readonly toolChoice?: ToolChoice }

export type TokenUsage = { readonly input: number; readonly output: number }

// model: the model that answered, as the provider reports it.
export type ModelReply = {
  readonly message: Message
  readonly text: string
  readonly toolCalls: readonly ToolCall[]
  readonly model: string
  readonly usage?: TokenUsage
}
