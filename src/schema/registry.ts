// The runtime args registry: generated files register each args type's schema under the type's name. Kept on
// globalThis so two copies of the package still share one registry.

import type { z } from 'zod'
import type { ArgsMeta, ArgsSchema } from '../types/schema.js'
import { fromZod } from './zod.js'

export type RegisteredArgs = { readonly schema: ArgsSchema<unknown>; readonly meta: ArgsMeta }

const KEY = Symbol.for('imm_harness_ts.args')

const registry = ((globalThis as Record<symbol, unknown>)[KEY] ??= new Map<string, RegisteredArgs>()) as Map<string, RegisteredArgs>

export function registerArgs(key: string, schema: z.ZodType, meta: ArgsMeta = {}) {
  registry.set(key, { schema: fromZod(schema), meta })
}

export const lookupArgs = (key: string): RegisteredArgs | undefined => registry.get(key)

export const registeredKeys = (): string[] => [...registry.keys()]

export class MissingSchemaError extends Error {
  override name = 'MissingSchemaError'
  constructor(readonly key: string) {
    super(`no schema registered for ${key}: run \`imm-harness gen\` (or the bundler plugin) and import the generated schemas file before creating the harness`)
  }
}

export function requireArgs(key: string): RegisteredArgs {
  const found = lookupArgs(key)
  if (!found) throw new MissingSchemaError(key)
  return found
}
