// createJudgeHandler: POST <case> -> { judged, passed, output }. A web-standard (Request) => Promise<Response> that
// grades a run on the server (keys stay there). Soft fail: it always answers 200; a refused case, a failed or
// skipped grading is { judged: false }, and a skipped one says why.

export type JudgeResponse = { readonly judged: true; readonly passed: boolean; readonly output: unknown } | { readonly judged: false; readonly skipped?: string }

export type JudgeHandlerConfig<Case, Verdict, Output = Verdict> = {
  // The request body as a case; throw to refuse it.
  readonly parse: (body: unknown) => Case
  readonly grade: (c: Case, signal: AbortSignal) => Verdict | Promise<Verdict>
  // Whether a verdict passes; default always.
  readonly passed?: (verdict: Verdict) => boolean
  // What is reported and returned; default the verdict.
  readonly output?: (verdict: Verdict, c: Case) => Output
  readonly onVerdict?: (output: Output, c: Case) => void | Promise<void>
  // Telemetry for a failing verdict.
  readonly onFail?: { readonly report?: (failure: { case: Case; verdict: Verdict; output: Output }) => void | Promise<void> }
  // A message if the handler can't run (e.g. a missing key).
  readonly unavailable?: () => string | undefined
  // A reason to skip quietly instead of failing (e.g. the grader's rate limit).
  readonly skip?: (error: unknown) => string | undefined
  // Any other failure: refused case, grading error, timeout.
  readonly onError?: (error: unknown) => void
  // Run before every response (e.g. flushing telemetry).
  readonly settle?: () => Promise<unknown>
  readonly timeoutMs?: number
  readonly maxBytes?: number
}

const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_MAX_BYTES = 256 * 1024

export function createJudgeHandler<Case, Verdict, Output = Verdict>(config: JudgeHandlerConfig<Case, Verdict, Output>) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES } = config

  async function judge(req: Request): Promise<JudgeResponse> {
    const missing = config.unavailable?.()
    if (missing) throw new Error(missing)
    const text = await req.text()
    if (text.length > maxBytes) throw new Error('judge: body too large')
    const c = config.parse(JSON.parse(text))
    const verdict = await config.grade(c, AbortSignal.any([req.signal, AbortSignal.timeout(timeoutMs)]))
    const output = config.output ? config.output(verdict, c) : (verdict as unknown as Output)
    const passed = config.passed ? config.passed(verdict) : true
    await config.onVerdict?.(output, c)
    if (!passed) await config.onFail?.report?.({ case: c, verdict, output })
    return { judged: true, passed, output }
  }

  return async (req: Request): Promise<Response> => {
    try {
      return Response.json(await judge(req))
    } catch (error) {
      const skipped = config.skip?.(error)
      if (!skipped) config.onError?.(error)
      return Response.json(skipped ? { judged: false, skipped } : { judged: false })
    } finally {
      await config.settle?.().catch(() => {})
    }
  }
}
