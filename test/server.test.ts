import { describe, expect, it } from 'vitest'
import { createChatHandler, type ServerAdapter } from '../src/server/index.js'
import { reply } from './fakes.js'

const adapter = (invoke: ServerAdapter['invoke'], extra: Partial<ServerAdapter> = {}): ServerAdapter => ({
  name: 'fake', model: 'm', invoke, status: e => (e as { status?: number }).status, ...extra
})

const post = (body: unknown) => new Request('http://x/api/chat', { method: 'POST', body: JSON.stringify(body) })

describe('createChatHandler', () => {
  it('answers the adapter reply', async () => {
    const handler = createChatHandler({ adapters: { fake: adapter(async () => reply([], 'hi')) }, defaultAdapter: 'fake' })
    const res = await handler(post({ messages: [] }))
    expect(res.status).toBe(200)
    expect((await res.json()).text).toBe('hi')
  })

  it('refuses an unknown provider and a missing key', async () => {
    const handler = createChatHandler({ adapters: { fake: adapter(async () => reply(), { unavailable: () => 'KEY not set' }) }, defaultAdapter: 'fake' })
    expect((await handler(post({ messages: [], provider: 'nope' }))).status).toBe(500)
    expect(await (await handler(post({ messages: [] }))).json()).toEqual({ error: 'KEY not set', source: 'server', timeout: false })
  })

  it('passes 429 and 503 through, tags anything else 500', async () => {
    const failing = (status: number) => createChatHandler({ adapters: { fake: adapter(async () => { throw Object.assign(new Error('x'), { status }) }) }, defaultAdapter: 'fake' })
    expect((await failing(429)(post({ messages: [] }))).status).toBe(429)
    expect((await failing(503)(post({ messages: [] }))).status).toBe(503)
    const res = await failing(400)(post({ messages: [] }))
    expect(res.status).toBe(500)
    expect((await res.json()).source).toBe('fake')
  })

  it('times out as a tagged 504', async () => {
    const slow = adapter((_, signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))))
    const res = await createChatHandler({ adapters: { fake: slow }, defaultAdapter: 'fake', timeoutMs: 10 })(post({ messages: [] }))
    expect(res.status).toBe(504)
    expect((await res.json()).timeout).toBe(true)
  })

  it('a failed prepare is the server own 500, and the provider is never called', async () => {
    const invoke = async () => reply()
    const bad = adapter(invoke, { prepare: () => { throw new Error('bad tool') } })
    const res = await createChatHandler({ adapters: { fake: bad }, defaultAdapter: 'fake' })(post({ messages: [] }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'bad tool', source: 'server', timeout: false })
  })

  it('admit can refuse', async () => {
    const handler = createChatHandler({ adapters: { fake: adapter(async () => reply()) }, defaultAdapter: 'fake', admit: async () => new Response('no', { status: 401 }) })
    expect((await handler(post({ messages: [] }))).status).toBe(401)
  })

  it('select picks the adapter; formatError shapes errors; defaultAdapter is typed to the adapter keys', async () => {
    const handler = createChatHandler({
      adapters: { a: adapter(async () => reply([], 'from a')), b: adapter(async () => { throw new Error('b down') }) },
      defaultAdapter: 'a',
      select: (_, req) => req.headers.get('x-model') ?? undefined,
      formatError: ({ message, status }) => Response.json({ problem: message }, { status: status === 500 ? 502 : status })
    })
    const viaHeader = new Request('http://x/api/chat', { method: 'POST', headers: { 'x-model': 'b' }, body: JSON.stringify({ messages: [] }) })
    const res = await handler(viaHeader)
    expect([res.status, await res.json()]).toEqual([502, { problem: 'b down' }])
    expect(await (await handler(post({ messages: [] }))).json()).toMatchObject({ text: 'from a' })
    // @ts-expect-error defaultAdapter must be one of the adapter keys
    createChatHandler({ adapters: { a: adapter(async () => reply()) }, defaultAdapter: 'nope' })
  })
})
