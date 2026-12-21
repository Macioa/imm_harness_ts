// createJudgeHandler: POST <case> -> JudgeResponse. A web-standard (Request) => Promise<Response> that grades a run
// on the server (keys stay there). Soft fail: it always answers 200; a refused case, a failed or skipped grading is
// { judged: false }, and a skipped one says why.

import type { Callback, JudgeFailure, JudgeResponse } from '../types/judge.js'

export type JudgeHandlerConfig<Case, Verdict, Output = Verdict> = {
  // Reported as the failure's judge; default 'judge'.
  readonly name?: string
  // The request body as a case; throw to refuse it.
  readonly parse: (body: unknown) => Case
  readonly grade: (c: Case, signal: AbortSignal) => Verdict | Promise<Verdict>
  // Whether a verdict passes; default always.
  readonly passed?: (verdict: Verdict) => boolean
  // What is reported and returned; default the verdict.
  readonly output?: (verdict: Verdict, c: Case) => Output
  readonly onVerdict?: (output: Output, c: Case) => Callback
  // Telemetry for a failing verdict (the same failure shape as a client judge's; attempt 0, final).
  readonly onFail?: { readonly report?: (failure: JudgeFailure<Case, Verdict, Output>) => Callback }
  // A message if the handler can't run (e.g. a missing key).
  readonly unavailable?: () => string | undefined
  // A reason to skip quietly instead of failing (e.g. the grader's rate limit).
  readonly skip?: (error: unknown) => string | undefined
  // Any other failure: refused case, grading error, timeout.
  readonly onError?: (error: unknown) => Callback
  // Run before every response (e.g. flushing telemetry).
  readonly settle?: () => Promise<unknown>
  readonly timeoutMs?: number
  // Request body cap, in bytes.
  readonly maxBytes?: number
}

const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_MAX_BYTES = 256 * 1024

const tooLarge = () => new Error('judge: body too large')

async function readBody(req: Request, maxBytes: number) {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge()
  const bytes = new Uint8Array(await req.arrayBuffer())
  if (bytes.byteLength > maxBytes) throw tooLarge()
  return new TextDecoder().decode(bytes)
}

export function createJudgeHandler<Case, Verdict, Output = Verdict>(config: JudgeHandlerConfig<Case, Verdict, Output>) {
  const { name = 'judge', timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES } = config

  async function judge(req: Request): Promise<JudgeResponse<Output>> {
    const missing = config.unavailable?.()
    if (missing) throw new Error(missing)
    const c = config.parse(JSON.parse(await readBody(req, maxBytes)))
    const verdict = await config.grade(c, AbortSignal.any([req.signal, AbortSignal.timeout(timeoutMs)]))
    const output = config.output ? config.output(verdict, c) : (verdict as unknown as Output)
    const passed = config.passed ? config.passed(verdict) : true
    await config.onVerdict?.(output, c)
    if (!passed) await config.onFail?.report?.({ judge: name, case: c, verdict, output, attempt: 0, final: true })
    return { judged: true, passed, output }
  }

  return async (req: Request): Promise<Response> => {
    try {
      return Response.json(await judge(req))
    } catch (error) {
      const skipped = config.skip?.(error)
      if (!skipped) await Promise.resolve(config.onError?.(error)).catch(() => {})
      return Response.json((skipped ? { judged: false, skipped } : { judged: false }) satisfies JudgeResponse)
    } finally {
      await config.settle?.().catch(() => {})
    }
  }
}
