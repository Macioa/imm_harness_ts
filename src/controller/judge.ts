// Judging a finished run: each judge that applies grades it, reports its output, and on a failing verdict reports
// it and may ask for the prompt to be answered again. Background judges never hold up the reply; no judge can fail
// a run (its own errors go to onError, and a failing callback never changes the outcome).

import type { AnyJudge, Callback, JudgedRun } from '../types/judge.js'
import type { RunEnv } from './env.js'

export type JudgeStep = 'pass' | 'retry' | 'fail'

const attemptsOf = (judge: AnyJudge) => judge.onFail?.retry?.attempts ?? 0

// A passing verdict passes; a failing one is retried while the judge has attempts left for this run.
export const judgeStep = (passed: boolean, attempt: number, attempts: number): JudgeStep =>
  passed ? 'pass' : attempt < attempts ? 'retry' : 'fail'

// Retrying needs the verdict before the reply goes out.
export const awaits = (judge: AnyJudge) => judge.mode === 'await' || attemptsOf(judge) > 0

// Stopping the run stops its judges; timeoutMs caps each one.
const signalFor = (judge: AnyJudge, env: RunEnv) => (judge.timeoutMs ? AbortSignal.any([env.signal, AbortSignal.timeout(judge.timeoutMs)]) : env.signal)

const settles = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })

// A caller's callback: run, awaited if async, its failure swallowed.
async function safely(callback: () => Callback) {
  try {
    await callback()
  } catch {
    // a callback's failure never reaches the run
  }
}

// One judgement, start to finish; the step it ends in, or undefined if the judge itself failed.
async function judgeOne(judge: AnyJudge, run: JudgedRun, env: RunEnv): Promise<{ step: JudgeStep; cooldownMs: number } | undefined> {
  const c = judge.toCase ? judge.toCase(run) : run
  let verdict: unknown
  try {
    const signal = signalFor(judge, env)
    verdict = await Promise.race([judge.judge(c, { signal }), settles(signal)])
  } catch (error) {
    await safely(() => judge.onError?.(error, c))
    return undefined
  }
  const output = judge.output ? judge.output(verdict, c) : verdict
  const passed = judge.passed ? judge.passed(verdict) : true
  const step = judgeStep(passed, run.attempt, attemptsOf(judge))
  await safely(() => judge.onVerdict?.(output, c))
  await safely(() => env.events.onVerdict({ judge: judge.name, output, passed, attempt: run.attempt }))
  if (!passed) await safely(() => judge.onFail?.report?.({ judge: judge.name, case: c, verdict, output, attempt: run.attempt, final: step === 'fail' }))
  return { step, cooldownMs: judge.onFail?.retry?.cooldownMs ?? 0 }
}

// Judges the run. Returns the cooldown before answering again, or undefined if the reply stands. When several
// judges ask for another answer, the longest cooldown is waited; each judge counts its own attempts.
export async function judgeRun(run: JudgedRun, env: RunEnv): Promise<number | undefined> {
  const judges = env.judges.filter(judge => !judge.when || judge.when(run))
  for (const judge of judges.filter(judge => !awaits(judge))) void judgeOne(judge, run, env)
  const steps = await Promise.all(judges.filter(awaits).map(judge => judgeOne(judge, run, env)))
  const retries = steps.filter(step => step?.step === 'retry')
  return retries.length ? Math.max(...retries.map(step => step!.cooldownMs)) : undefined
}
