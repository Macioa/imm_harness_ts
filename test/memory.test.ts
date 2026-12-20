import { describe, expect, it } from 'vitest'
import { createHarness } from '../src/index.js'
import { fakeConnection, finish } from './fakes.js'

describe('memory', () => {
  it('keeps the last N exchanges and sends them as context', async () => {
    const { connection, requests } = fakeConnection('m', ['a', 'b', 'c'].map(finish))
    const harness = createHarness({ connections: [connection], memory: { limit: 2 } })
    for (const q of ['1', '2', '3']) await harness.run(q)
    expect(harness.getState().memory).toEqual([{ prompt: '2', response: 'b' }, { prompt: '3', response: 'c' }])
    expect(requests[2]?.messages.map(m => [m.type, m.data.content])).toEqual([
      ['system', expect.any(String)], ['human', '1'], ['ai', 'a'], ['human', '2'], ['ai', 'b'], ['human', '3']
    ])
  })

  it('saves nothing for a failed run', async () => {
    const { connection } = fakeConnection('m', [new Error('x')])
    const harness = createHarness({ connections: [connection] })
    await expect(harness.run('q')).rejects.toThrow('x')
    expect(harness.getState().memory).toEqual([])
  })
})
