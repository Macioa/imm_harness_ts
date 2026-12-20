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
  retry: { count: 2, unavailableWaitMs: 30_000 },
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
  classify: error => (error.status === 529 ? 'unavailable' : 'fatal'), // timeout | unavailable | usage_limit | fatal
}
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
| Retry on timeout or unavailable, wait on unavailable | `retry.count` (2), `retry.unavailableWaitMs` |
| Backup LLM chain, moved forward for the rest of the run | `connections[1..]`, `retry.backupCount` |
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
  controller/   pure decisions (decide.ts) + effects: run, loop, tools, reply, context
    call/       model call pipeline: rate gate → call → log → retry/fallback
  connections/  http connection, errors, sliding window
  schema/       ArgsSchema from zod, the args registry (imm_harness_ts/schema, for generated files)
  gen/          the generator: scan, read types + JSDoc, ts-to-zod, emit (imm_harness_ts/gen)
  cli/          imm-harness gen [--watch | --check]
  plugin/       bundler plugin over unplugin (imm_harness_ts/plugin)
  server/       createChatHandler (imm_harness_ts/server)
  langchain/    langchainAdapter (imm_harness_ts/langchain)
```

## Upgrading from 1.x

`defineTool({ args: z.object(…) })` is gone. Move each args schema to a TS type in a `*.tools.ts` file, generate, and
use `defineTool('MyArgs', { name, run })`. zod is now internal, so drop it from your dependencies unless you use it
elsewhere.
