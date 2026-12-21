import { describe, expect, it, vi } from 'vitest'
import { createHarness, defineJudge, httpJudge, judgeStep, type JudgedRun } from '../src/index.js'
import { createJudgeHandler } from '../src/server/index.js'
import { fakeConnection, finish } from './fakes.js'

type Verdict = { pass: boolean; score: number }

const settle = () => new Promise(resolve => setTimeout(resolve, 0))

describe('judges', () => {
  it('a background judge gets the shaped case; its output goes to onVerdict and the event', async () => {
    const judged: unknown[] = []
    const onVerdict = vi.fn()
    const judge = defineJudge<{ q: string; a: string }, Verdict, number>({
      name: 'j',
      toCase: ({ prompt, reply }) => ({ q: prompt, a: reply }),
      judge: c => (judged.push(c), { pass: true, score: 90 }),
      passed: v => v.pass,
      output: v => v.score,
      onVerdict
    })
    const events = { onVerdict: vi.fn() }
    const harness = createHarness({ connections: [fakeConnection('p', [finish('hi')]).connection], judges: [judge], events })
    expect(await harness.run('q')).toBe('hi')
    await settle()
    expect(judged).toEqual([{ q: 'q', a: 'hi' }])
    expect(onVerdict).toHaveBeenCalledWith(90, { q: 'q', a: 'hi' })
    expect(events.onVerdict).toHaveBeenCalledWith({ judge: 'j', output: 90, passed: true, attempt: 0 })
  })

  it('a failing verdict is reported and answered again, until it passes', async () => {
    const report = vi.fn()
    const verdicts = [false, true]
    const judge = defineJudge<JudgedRun, boolean>({
      name: 'j',
      judge: () => verdicts.shift()!,
      passed: v => v,
      onFail: { retry: { attempts: 2, cooldownMs: 1 }, report }
    })
    const primary = fakeConnection('p', [finish('bad'), finish('good')])
    const harness = createHarness({ connections: [primary.connection], judges: [judge] })
    expect(await harness.run('q')).toBe('good')
    expect(report).toHaveBeenCalledTimes(1)
    expect(report.mock.calls[0]![0]).toMatchObject({ judge: 'j', verdict: false, attempt: 0, final: false })
    expect(harness.getState().memory).toEqual([{ prompt: 'q', response: 'good' }])
  })

  it('the last answer stands once retries run out', async () => {
    const report = vi.fn()
    const judge = defineJudge<JudgedRun, boolean>({ name: 'j', judge: () => false, passed: v => v, onFail: { retry: { attempts: 1 }, report } })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('a'), finish('b')]).connection], judges: [judge] })
    expect(await harness.run('q')).toBe('b')
    expect(report.mock.calls.map(([f]) => [f.attempt, f.final])).toEqual([[0, false], [1, true]])
  })

  it('report only: the reply goes out at once, the failure is reported after', async () => {
    const report = vi.fn()
    const slowFail = () => new Promise<boolean>(resolve => setTimeout(() => resolve(false), 20))
    const judge = defineJudge<JudgedRun, boolean>({ name: 'j', judge: slowFail, passed: v => v, onFail: { report } })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('a')]).connection], judges: [judge] })
    expect(await harness.run('q')).toBe('a')
    expect(report).not.toHaveBeenCalled()
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(report).toHaveBeenCalledTimes(1)
  })

  it("a judge's own failure never fails the run", async () => {
    const onError = vi.fn()
    const judge = defineJudge<JudgedRun, unknown>({ name: 'j', mode: 'await', judge: () => Promise.reject(new Error('grader down')), onError })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('a')]).connection], judges: [judge] })
    expect(await harness.run('q')).toBe('a')
    expect(onError.mock.calls[0]![0]).toHaveProperty('message', 'grader down')
  })

  it('when skips runs; timeoutMs caps a judgement', async () => {
    const skipped = defineJudge({ name: 's', when: () => false, judge: vi.fn() })
    const onError = vi.fn()
    const slow = defineJudge({ name: 't', mode: 'await', timeoutMs: 5, judge: () => new Promise(() => {}), onError })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('a')]).connection], judges: [skipped, slow] })
    expect(await harness.run('q')).toBe('a')
    expect(skipped.judge).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalled()
  })

  it("a throwing callback is swallowed and doesn't cost the retry", async () => {
    const onError = vi.fn()
    const verdicts = [false, true]
    const judge = defineJudge<JudgedRun, boolean>({
      name: 'j',
      judge: () => verdicts.shift()!,
      passed: v => v,
      onVerdict: () => { throw new Error('metrics down') },
      onFail: { retry: { attempts: 1 }, report: () => Promise.reject(new Error('alerts down')) },
      onError
    })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('bad'), finish('good')]).connection], judges: [judge] })
    expect(await harness.run('q')).toBe('good')
    expect(onError).not.toHaveBeenCalled()
  })

  it('stopping the run stops an awaited judge', async () => {
    const stop = new AbortController()
    const onError = vi.fn()
    const judge = defineJudge<JudgedRun, unknown>({
      name: 'j',
      mode: 'await',
      judge: () => (setTimeout(() => stop.abort(), 5), new Promise(() => {})),
      onError
    })
    const harness = createHarness({ connections: [fakeConnection('p', [finish('a')]).connection], judges: [judge] })
    await harness.run('q', { signal: stop.signal }).catch(() => {})
    expect(onError).toHaveBeenCalled()
  })

  it('judgeStep is pure', () => {
    expect(judgeStep(true, 0, 2)).toBe('pass')
    expect(judgeStep(false, 1, 2)).toBe('retry')
    expect(judgeStep(false, 2, 2)).toBe('fail')
  })
})

describe('createJudgeHandler + httpJudge', () => {
  const handler = (overrides = {}) =>
    createJudgeHandler<{ answer: string }, Verdict, { score: number }>({
      parse: body => {
        if (typeof (body as { answer?: unknown })?.answer !== 'string') throw new Error('expected { answer }')
        return body as { answer: string }
      },
      grade: c => ({ pass: c.answer !== 'bad', score: c.answer === 'bad' ? 10 : 95 }),
      passed: v => v.pass,
      output: v => ({ score: v.score }),
      ...overrides
    })
  const post = (h: (req: Request) => Promise<Response>, body: unknown) =>
    h(new Request('http://x/judge', { method: 'POST', body: JSON.stringify(body) })).then(r => r.json())

  it('grades, reports a fail, and answers with the output', async () => {
    const report = vi.fn()
    expect(await post(handler({ onFail: { report } }), { answer: 'bad' })).toEqual({ judged: true, passed: false, output: { score: 10 } })
    expect(report).toHaveBeenCalledWith({ judge: 'judge', case: { answer: 'bad' }, verdict: { pass: false, score: 10 }, output: { score: 10 }, attempt: 0, final: true })
  })

  it('caps the body in bytes', async () => {
    const onError = vi.fn()
    expect(await post(handler({ maxBytes: 20, onError }), { answer: 'ééééééééééé' })).toEqual({ judged: false })
    expect(onError.mock.calls[0]![0]).toHaveProperty('message', 'judge: body too large')
  })

  it('soft fails: a refused case, a skip, settle always runs', async () => {
    const onError = vi.fn()
    const settled = vi.fn(async () => {})
    expect(await post(handler({ onError, settle: settled }), { nope: 1 })).toEqual({ judged: false })
    expect(onError).toHaveBeenCalled()
    const skip = handler({ grade: () => Promise.reject(new Error('429')), skip: (e: Error) => (e.message === '429' ? 'rate_limited' : undefined), settle: settled })
    expect(await post(skip, { answer: 'x' })).toEqual({ judged: false, skipped: 'rate_limited' })
    expect(settled).toHaveBeenCalledTimes(2)
  })

  it('httpJudge posts the case and reads the output', async () => {
    const h = handler()
    const judge = httpJudge<{ answer: string }, { score: number }>({ url: 'http://x/judge', fetch: (url, init) => h(new Request(url as string, init)) })
    expect(await judge({ answer: 'fine' }, { signal: new AbortController().signal })).toEqual({ score: 95 })
  })
})
