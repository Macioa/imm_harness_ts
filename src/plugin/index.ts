// imm_harness_ts/plugin: runs the generator when a build starts and again when a tool file changes, so nobody has
// to remember to. One plugin for Vite, Rollup, esbuild, webpack and Rspack (through unplugin, an optional peer).
//   vite.config.ts:  plugins: [immHarness.vite()]

import { resolve } from 'node:path'
import { createUnplugin } from 'unplugin'
import { resolveGenOptions, writeSchemas, type GenOptions } from '../gen/index.js'

async function regenerate(options: GenOptions, fail: (message: string) => void) {
  const result = await writeSchemas(options)
  if (result.errors.length) fail(`imm-harness gen failed:\n  ${result.errors.join('\n  ')}`)
}

export const immHarness = createUnplugin((input: Partial<GenOptions> = {}) => {
  const options = resolveGenOptions(input)
  const out = resolve(options.root, options.out)
  const isToolFile = (id: string) => id.endsWith(options.suffix) && resolve(id) !== out
  return {
    name: 'imm-harness',
    async buildStart() {
      await regenerate(options, message => {
        throw new Error(message)
      })
    },
    async watchChange(id) {
      if (isToolFile(id)) await regenerate(options, message => console.warn(message))
    },
    vite: {
      configureServer(server) {
        server.watcher.on('all', (_, file) => {
          if (isToolFile(file)) void regenerate(options, message => server.config.logger.error(message))
        })
      }
    }
  }
})

export default immHarness
