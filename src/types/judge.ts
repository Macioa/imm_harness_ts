// A judge grades each finished run. Shape what it grades (toCase), what it reports (output), and what a failing
// verdict does (onFail): answer again, report it, or both.

import type { HarnessState } from './state.js'

// A finished run as judges see it. attempt: 0 for the first answer, then 1, 2… for answers after a failed verdict.
export type JudgedRun = { readonly prompt: string; readonly reply: string; readonly state: HarnessState; readonly attempt: number }

// A failing verdict. final: no retry is left, so this reply is the one the caller gets.
export type JudgeFailure<Case = JudgedRun, Verdict = unknown, Output = Verdict> = {
  readonly judge: string
  readonly case: Case
  readonly verdict: Verdict
  readonly output: Output
  readonly attempt: number
  readonly final: boolean
}

// What a judge endpoint (createJudgeHandler) answers: always 200; judged false when it couldn't grade.
export type JudgeResponse<Output = unknown> =
  | { readonly judged: true; readonly passed: boolean; readonly output: Output }
  | { readonly judged: false; readonly skipped?: string }

// A callback's result: awaited when it is a promise, and its failure kept away from the run.
export type Callback = void | Promise<void>

export type JudgeOnFail<Case = JudgedRun, Verdict = unknown, Output = Verdict> = {
  // Answer the prompt again from a fresh loop, up to attempts more times, waiting cooldownMs before each. Implies
  // mode 'await'.
  readonly retry?: { readonly attempts: number; readonly cooldownMs?: number }
  // Telemetry for each failing verdict (an alert, a log line, a span attribute).
  readonly report?: (failure: JudgeFailure<Case, Verdict, Output>) => Callback
}

export type Judge<Case = JudgedRun, Verdict = unknown, Output = Verdict> = {
  readonly name: string
  // Which runs are judged (sampling, skipping empty replies); default all.
  readonly when?: (run: JudgedRun) => boolean
  // What is graded; default the run itself.
  readonly toCase?: (run: JudgedRun) => Case
  readonly judge: (c: Case, options: { readonly signal: AbortSignal }) => Verdict | Promise<Verdict>
  // Whether a verdict passes; default always (a judge that only records).
  readonly passed?: (verdict: Verdict) => boolean
  // What the judge reports to onVerdict, onFail and the onVerdict event; default the verdict.
  readonly output?: (verdict: Verdict, c: Case) => Output
  // background (default): the reply goes out at once and the verdict follows. await: the run waits for it.
  readonly mode?: 'background' | 'await'
  // Cap on one judgement; a judge that times out counts as an error, never a fail.
  readonly timeoutMs?: number
  readonly onVerdict?: (output: Output, c: Case) => Callback
  readonly onFail?: JudgeOnFail<Case, Verdict, Output>
  // The judge itself failed (threw, timed out). The reply stands.
  readonly onError?: (error: unknown, c: Case) => Callback
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyJudge = Judge<any, any, any>
