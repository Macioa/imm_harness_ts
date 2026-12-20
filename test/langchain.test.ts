import { FakeListChatModel } from '@langchain/core/utils/testing'
import { describe, expect, it } from 'vitest'
import { langchainAdapter } from '../src/langchain/index.js'
import { createChatHandler } from '../src/server/index.js'

describe('langchainAdapter', () => {
  it('runs a LangChain model behind the chat handler', async () => {
    const fake = langchainAdapter({ name: 'fake', model: 'fake-1', create: () => new FakeListChatModel({ responses: ['hello'] }) })
    const handler = createChatHandler({ adapters: { fake }, defaultAdapter: 'fake' })
    const res = await handler(new Request('http://x', { method: 'POST', body: JSON.stringify({ messages: [{ type: 'human', data: { content: 'hi' } }] }) }))
    const body = await res.json()
    expect(body.text).toBe('hello')
    expect(body.model).toBe('fake-1')
    expect(body.toolCalls).toEqual([])
  })
})
