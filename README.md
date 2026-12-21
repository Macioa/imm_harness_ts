# imm_harness_ts

A typed LLM tool-loop harness. Any AI connection plugs in, along with retries, a rate window, backup LLMs, memory, a
tool registry and a server handler that runs on any host. The core is functional (pure decisions, immutable state,
reducers) with side effects kept to a thin shell. Tool args are plain TypeScript types; their runtime schemas are
generated for you, so you never write a schema.

```
npm i github:Macioa/imm_harness_ts
npm i -D ts-to-zod                   # the schema generator (brings its own TypeScript)
npm i -D unplugin                    # only for the bundler plugin
```

## Tool args are TS types

Put args types in `*.tools.ts` files. Exported interfaces or types whose name ends in `Args` become tool args. The
type's JSDoc is the tool description, `@example` is its example prompt, and each field's doc is what the model sees
for that arg. JSDoc constraints (`@minimum`, `@maxLength`, `@format`, …) are enforced.

```ts
// src/weather.tools.ts
import { defineTool } from 'imm_harness_ts'

/**
 * Current weather for a city.
 * @example Is it raining in Lisbon?
 */
export interface GetWeatherArgs {
  /** The city name */
  city: string
  /** @minimum 1 */
  days: number
  units?: 'c' | 'f'
}

export const getWeather = defineTool('GetWeatherArgs', {
  name: 'get_weather',
  run: async ({ city, days }, ctx) => weatherApi.forecast(city, days, ctx.signal), // typed from GetWeatherArgs
})
```

The key `'GetWeatherArgs'` is checked at compile time: a key with no generated schema is a type error, and
`createHarness` throws `MissingSchemaError` at startup if the schemas file wasn't imported.

### Generating the schemas

The generator (ts-to-zod underneath) writes one file, `src/imm-harness.schemas.ts` by default. Import it once at
your entry point: `import './imm-harness.schemas.js'`.

| Setup | How it runs |
|---|---|
| Vite / Rollup / esbuild / webpack / Rspack | `plugins: [immHarness.vite()]` (`import { immHarness } from 'imm_harness_ts/plugin'`). Generates at build start and when a `*.tools.ts` changes. |
| No bundler | `"prebuild": "imm-harness gen"`, and `imm-harness gen --watch` while developing |
| CI | `imm-harness gen --check` exits 1 if the file is out of date |

The generated file checks that each schema matches its TS type both ways, so a drifted schema fails `tsc`.
Options can be flags or an `imm-harness.config.json`: `root`, `out`, `suffix` (`.tools.ts`), `argsSuffix` (`Args`),
`importFrom` (`imm_harness_ts/schema`), `importExtension` (`.js` for NodeNext, `''` for bundlers).

**Limits:** args types must be plain data. Generics, functions and types imported from other packages aren't
supported; the generator names each one with its file and line.

**Escape hatch:** `defineTool({ name, description, args: jsonSchemaArgs<T>(schema), run })` takes a raw JSON schema.

**Typed tool context:** `const { defineTool } = toolkit<AppContext>()` types `ctx.app`.

## Client

```ts
import { createHarness, createToolRegistry, httpConnection, slidingWindow } from 'imm_harness_ts'
import './imm-harness.schemas.js'
import { getWeather } from './weather.tools.js'

const tools = createToolRegistry([getWeather]) // immutable: register/disable/only return new registries

const harness = createHarness({
  connections: [
    httpConnection({ name: 'primary', url: '/api/chat', body: { provider: 'primary' }, rateLimited: true, headers: auth }),
    httpConnection({ name: 'backup', url: '/api/chat', body: { provider: 'backup' } }), // backup LLM
  ],
  tools,
  toolContext: async () => ({ apiKey: await getApiKey() }), // typed as ctx.app
  prompts: { system: SYSTEM_PROMPT, offTopicReply: 'I can only help with weather.' },
  loop: { maxToolCalls: 9 },
  retry: {
    primary: { retries: 2 }, // waits: none after a timeout, 30 s after anything else
    backup: { retries: 2, cooldownMs: ({ attempt }) => attempt * 5_000, on: ['rate_limited', 'timeout'] },
  },
  memory: { limit: 3 },
  rateLimiter: slidingWindow({ limit: 10, windowMs: 60_000, freeSlots: 2, lockMs: 30_000 }),
  isFatalToolError: e => e instanceof ServiceDownError,
  failures: [{ name: 'service_down', match: e => e instanceof ServiceDownError, reply: 'The weather service is down.' }],
  events: { onCooldown, onFallback, onModelCall, onNetworkError, onComplete, onUndelivered },
})

const reply = await harness.run('Is it raining in Lisbon?', { signal })
harness.setBackup(true) // every call to the backup; ends any cooldown at once
```

### Custom connections

```ts
const mine: ModelConnection = {
  name: 'my-provider',
  async call(request, { signal, reportNetworkError }) { /* … */ return { message, text, toolCalls, model } },
  classify: error => (error.status === 529 ? 'unavailable' : 'fatal'), // timeout | unavailable | rate_limited | usage_limit | fatal
  retry: { retries: 3, cooldownMs: 2_000 }, // its own policy wins over retry.primary / retry.backup
}
```

### Judges

A judge grades each finished run. You choose what it grades (`toCase`), what it reports (`output`), and what a
failing verdict does (`onFail`): answer the prompt again, report it, or both. A judge's own error never fails a run.

```ts
import { defineJudge, httpJudge } from 'imm_harness_ts'

const grader = defineJudge<Case, Verdict, Score>({
  name: 'grader',
  when: run => run.reply.length > 0 && Math.random() < 0.5, // which runs; default all
  toCase: ({ prompt, reply, state }) => ({ prompt, answer: reply, toolResults: state.run.toolCalls }),
  judge: httpJudge({ url: '/api/judge' }), // or any (case, { signal }) => Verdict
  passed: v => v.pass, // default: always passes
  output: v => ({ score: v.score }), // default: the verdict
  mode: 'background', // or 'await' (implied by retry)
  timeoutMs: 20_000,
  onVerdict: score => metrics.record(score),
  onFail: {
    retry: { attempts: 1, cooldownMs: 0 }, // answer again from a fresh loop; the last answer stands
    report: ({ output, case: c, attempt, final }) => alert(c, output),
  },
  onError: error => console.warn(error),
})

createHarness({ connections, judges: [grader], events: { onVerdict } })
```

Callbacks may be async; one that throws never changes the outcome. Stopping a run stops its awaited judges. When
several judges ask for another answer, the longest cooldown is waited, and each judge counts its own attempts.

On the server, `createJudgeHandler` grades a posted case and always answers 200 with a `JudgeResponse<Output>`
(`{ judged, passed, output }`); `onFail.report` gets the same `JudgeFailure` shape as a client judge's:

```ts
import { createJudgeHandler } from 'imm_harness_ts/server'

export default createJudgeHandler({
  parse: body => asCase(body), // throw to refuse
  grade: (c, signal) => callGraderModel(c, signal),
  passed: v => v.pass,
  output: v => v,
  onFail: { report: ({ case: c, verdict }) => alert(c, verdict) },
  skip: error => (error instanceof RateLimited ? 'rate_limited' : undefined), // quiet skip
  onError: error => console.warn(error),
  settle: () => flushTelemetry(),
})
```

## Server

```ts
import { createChatHandler } from 'imm_harness_ts/server'
import { langchainAdapter, requireEnv } from 'imm_harness_ts/langchain' // optional peer: @langchain/core

export default createChatHandler({
  adapters: {
    primary: langchainAdapter({ name: 'primary', model: 'model-a', rateLimited: true, unavailable: requireEnv('PRIMARY_API_KEY'),
      create: () => new SomeLangChainChatModel({ model: 'model-a', maxRetries: 0 }) }),
    backup: langchainAdapter({ name: 'backup', model: 'model-b', unavailable: requireEnv('BACKUP_API_KEY'),
      create: () => new OtherLangChainChatModel({ model: 'model-b', maxRetries: 0 }) }),
  },
  defaultAdapter: 'primary',
  timeoutMs: 20_000,
  admit: async (req, adapter, signal) => (await verify(req, signal)) ? undefined : new Response(null, { status: 401 }),
  select: (body, req) => body.provider, // which adapter; default body.provider, then defaultAdapter
  formatError: ({ message, source, status, timeout }) => Response.json({ error: message, source, timeout }, { status }), // the default
})
```

`createChatHandler` returns `(Request) => Promise<Response>`, which works on Netlify, Cloudflare, Vercel, Deno, Bun and Hono.

## Behaviour

| Feature | Config |
|---|---|
| Tool loop (a tool call every turn) | `loop.toolChoice` |
| Tool call limit, checked after each turn | `loop.maxToolCalls` (9) |
| finish / no_appropriate_tool (ends on the second) / off_topic (fixed reply) / reset_context | `builtins` (on/off, name, description) |
| Final reply check + retry | `reply.validate`, `reply.retries` (1) |
| Result cache `tool(args)`: refuse a repeat that succeeded, rerun a failed one | built in |
| Prompt reduction | `prompt.reduce` |
| Memory of the last N exchanges | `memory.limit` (3) |
| Retry with cooldown, per kind (timeout, unavailable, rate_limited) | `retry.primary`, `retry.backup`, a connection's `retry` (2 / 0 retries; 30 s wait except after a timeout) |
| Backup LLM chain, moved forward for the rest of the run | `connections[1..]` |
| Judges: grade each run, shaped output, retry and/or report on fail | `judges`, `defineJudge`, `httpJudge`, `createJudgeHandler`, `onVerdict` |
| Manual backup switch | `harness.setBackup()` |
| Rate window with cooldown, lock on usage limit | `rateLimiter` |
| Fixed replies for known failures | `failures`, `isFatalToolError` |
| Model call and network error logs | `logs`, `onModelCall`, `onNetworkError` |
| Any state store (Redux, Zustand, …) | `store: Store<HarnessState>` |

## Layout

```
src/
  index.ts  harness.ts  config.ts     public API, composition root, defaults
  types/        data types and ports (ModelConnection, RateLimiter, Store)
  model/        immutable state + pure reducers, tool registry
  view/         messages, prompts, reply check, events
  controller/   pure decisions (decide.ts) + effects: run, loop, tools, reply, context, judge
    call/       model call pipeline: rate gate → call → log → retry/fallback
  connections/  http connection, http judge, errors, sliding window
  schema/       ArgsSchema from zod, the args registry (imm_harness_ts/schema, for generated files)
  gen/          the generator: scan, read types + JSDoc, ts-to-zod, emit (imm_harness_ts/gen)
  cli/          imm-harness gen [--watch | --check]
  plugin/       bundler plugin over unplugin (imm_harness_ts/plugin)
  server/       createChatHandler, createJudgeHandler (imm_harness_ts/server)
  langchain/    langchainAdapter (imm_harness_ts/langchain)
```

## Upgrading to 2.1

- `retry.count`, `retry.backupCount` and `retry.unavailableWaitMs` still work; `retry.primary` / `retry.backup` (and a
  connection's own `retry`) set retries, cooldown and retried kinds per connection.
- Policies are by position: the first connection gets `retry.primary`, every other `retry.backup`; give one backup its
  own policy with its `retry`.
- New error kind `rate_limited`, retried by default. `httpConnection` now classes a 429 from a connection outside the
  rate window as `rate_limited` (it was `fatal`), so it is retried.

## Upgrading from 1.x

`defineTool({ args: z.object(…) })` is gone. Move each args schema to a TS type in a `*.tools.ts` file, generate, and
use `defineTool('MyArgs', { name, run })`. zod is now internal, so drop it from your dependencies unless you use it
elsewhere.
