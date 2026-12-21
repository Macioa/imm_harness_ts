// httpJudge: a judge function that posts the case to a judge endpoint (such as createJudgeHandler) and reads its
// verdict from the response.

import type { JudgeResponse } from '../types/judge.js'

export type HttpJudgeOptions<Verdict> = {
  readonly url: string | URL
  readonly headers?: Readonly<Record<string, string>> | (() => Readonly<Record<string, string>>)
  readonly fetch?: typeof fetch
  // Lets the request outlive a closing page; default true.
  readonly keepalive?: boolean
  // The verdict from the response body; default the handler's output (a JudgeResponse<Verdict>), or undefined when
  // it didn't judge.
  readonly read?: (body: unknown) => Verdict
}

function defaultRead<Verdict>(body: unknown): Verdict | undefined {
  const response = body as JudgeResponse<Verdict> | null
  return response?.judged ? response.output : undefined
}

export function httpJudge<Case, Verdict = unknown>(options: HttpJudgeOptions<Verdict>) {
  const { url, headers, keepalive = true, read = defaultRead as (body: unknown) => Verdict } = options
  return async (c: Case, { signal }: { readonly signal: AbortSignal }): Promise<Verdict> => {
    const extra = typeof headers === 'function' ? headers() : headers
    const res = await (options.fetch ?? fetch)(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extra },
      body: JSON.stringify(c),
      keepalive,
      signal
    })
    if (!res.ok) throw new Error(`judge ${res.status}`)
    return read(await res.json())
  }
}
