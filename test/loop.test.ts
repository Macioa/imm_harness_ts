import { describe, expect, it } from 'vitest'
import { createHarness } from '../src/index.js'
import { call, echo, fakeConnection, finish, flaky, reply } from './fakes.js'

describe('tool loop', () => {
  it('runs data tools then finishes with the finish reply', async () => {
    const { connection, requests } = fakeConnection('m', [reply([call('echo', { text: 'hi' })]), finish('done')])
    const harness = createHarness({ connections: [connection], tools: [echo] })
    expect(await harness.run('q')).toBe('done')
    expect(harness.getState().run.toolCalls['echo({"text":"hi"})']).toEqual({ ok: true, result: 'HI' })
    expect(requests[0]?.toolChoice).toBe('any')
    expect(requests[0]?.tools?.map(t => t.function.name)).toEqual(['echo', 'finish_and_reply', 'no_appropriate_tool', 'off_topic_question'])
  })

  it('writes the final reply in one more call when finish came with data calls', async () => {
    const { connection, requests } = fakeConnection('m', [reply([call('echo', { text: 'a' }), call('finish_and_reply', { reply: 'early' })]), reply([], 'late')])
    expect(await createHarness({ connections: [connection], tools: [echo] }).run('q')).toBe('late')
    expect(requests[1]?.toolChoice).toBe('none')
  })

  it('refuses a repeat of a succeeded call and reruns a failed one', async () => {
    const tool = flaky([new Error('boom')])
    const { connection, requests } = fakeConnection('m', [reply([call('flaky')]), reply([call('flaky')]), reply([call('flaky')]), finish('ok')])
    const harness = createHarness({ connections: [connection], tools: [tool] })
    await harness.run('q')
    const toolText = (i: number) => requests[i]?.messages.at(-1)?.data.content
    expect(toolText(1)).toContain('boom')
    expect(toolText(2)).toContain('"ok":true')
    expect(toolText(3)).toContain('already succeeded')
  })

  it('ends with a fixed reply on off_topic and runs none of its calls', async () => {
    const { connection } = fakeConnection('m', [reply([call('echo', { text: 'x' }), call('off_topic_question')])])
    const harness = createHarness({ connections: [connection], tools: [echo], prompts: { offTopicReply: 'nope' } })
    expect(await harness.run('q')).toBe('nope')
    expect(harness.getState().run.toolCalls).toEqual({})
  })

  it('ends on the second no_appropriate_tool', async () => {
    const { connection } = fakeConnection('m', [reply([call('no_appropriate_tool')]), reply([call('no_appropriate_tool')]), reply([], 'best effort')])
    expect(await createHarness({ connections: [connection] }).run('q')).toBe('best effort')
  })

  it('stops at the tool call limit', async () => {
    const steps = [1, 2, 3].map(n => reply([call('echo', { text: String(n) })]))
    const { connection } = fakeConnection('m', [...steps, reply([], 'limited')])
    expect(await createHarness({ connections: [connection], tools: [echo], loop: { maxToolCalls: 3 } }).run('q')).toBe('limited')
  })

  it('nudges a turn with no tool call', async () => {
    const { connection, requests } = fakeConnection('m', [reply([], 'chatty'), finish('ok')])
    await createHarness({ connections: [connection], prompts: { noToolCall: 'CALL A TOOL' } }).run('q')
    expect(requests[1]?.messages.at(-1)?.data.content).toBe('CALL A TOOL')
  })

  it('asks again for an unusable final reply, then fails', async () => {
    const markup = reply([], '<invoke name="x">')
    const { connection } = fakeConnection('m', [reply([call('no_appropriate_tool'), call('no_appropriate_tool')]), markup, reply([], '  ')])
    await expect(createHarness({ connections: [connection], prompts: { noUsableReply: 'no reply' } }).run('q')).rejects.toThrow('no reply')
  })

  it('reset_context reloads the keys the model picks', async () => {
    const { connection, requests } = fakeConnection('m', [
      reply([call('echo', { text: 'a' })]),
      reply([call('reset_context')]),
      reply([call('select_keys', { keys: ['toolCalls.echo({"text":"a"})'] })]),
      finish('ok')
    ])
    await createHarness({ connections: [connection], tools: [echo], builtins: { reset_context: true } }).run('q')
    expect(requests[3]?.messages.at(-1)?.data.content).toBe('{"toolCalls.echo({\\"text\\":\\"a\\"})":{"ok":true,"result":"A"}}')
  })

  it('reduces the prompt when enabled', async () => {
    const { connection, requests } = fakeConnection('m', [reply([], 'short'), finish('ok')])
    const harness = createHarness({ connections: [connection], prompt: { reduce: true } })
    await harness.run('a long question')
    expect(harness.getState().run.prompt).toEqual({ original: 'a long question', reduced: 'short' })
    expect(requests[1]?.messages.at(-1)?.data.content).toBe('short')
  })

  it('limits a run to the named data tools', async () => {
    const { connection, requests } = fakeConnection('m', [finish('ok')])
    await createHarness({ connections: [connection], tools: [echo] }).run('q', { tools: [] })
    expect(requests[0]?.tools?.map(t => t.function.name)).not.toContain('echo')
  })
})
