// The one place zod is turned into an ArgsSchema. Internal: the harness and generated files use it, users don't.

import { z } from 'zod'
import type { ArgsSchema } from '../types/schema.js'

const message = (error: z.ZodError) => z.prettifyError(error)

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

// A union of literals (how a TS union like 'a' | 'b' comes out) as a plain enum: some providers (Gemini) reject
// `const`. Other keys of the union node (description, default) are kept.
function literalEnum(node: Json): Json | null {
  const options = node.anyOf
  if (!Array.isArray(options) || !options.length || !options.every(o => isObject(o) && 'const' in o)) return null
  const values = options.map(o => (o as Json).const)
  const types = [...new Set(values.map(v => (v === null ? 'null' : typeof v)))]
  const { anyOf: _, ...rest } = node
  return { ...(types.length === 1 ? { type: types[0] } : {}), ...rest, enum: values }
}

// A lone `const` likewise becomes a one-value enum.
function loneConst(node: Json): Json | null {
  if (!('const' in node)) return null
  const { const: value, ...rest } = node
  return { ...rest, enum: [value] }
}

// The JSON schema as model providers take it, applied all the way down.
export function toProviderSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toProviderSchema)
  if (!isObject(value)) return value
  const node = literalEnum(value) ?? loneConst(value) ?? value
  return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, toProviderSchema(child)]))
}

export function fromZod<T>(schema: z.ZodType<T>): ArgsSchema<T> {
  let json: Record<string, unknown> | undefined
  return {
    get jsonSchema() {
      return (json ??= toProviderSchema(z.toJSONSchema(schema)) as Record<string, unknown>)
    },
    parse: value => {
      const result = schema.safeParse(value)
      if (!result.success) throw new Error(message(result.error))
      return result.data
    },
    safeParse: value => {
      const result = schema.safeParse(value)
      return result.success ? { ok: true, value: result.data } : { ok: false, error: message(result.error) }
    }
  }
}

export { z }
