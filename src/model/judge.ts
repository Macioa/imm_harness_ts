// defineJudge: a judge with its case, verdict and output types inferred and checked together.

import type { Judge, JudgedRun } from '../types/judge.js'

export const defineJudge = <Case = JudgedRun, Verdict = unknown, Output = Verdict>(judge: Judge<Case, Verdict, Output>) => judge
