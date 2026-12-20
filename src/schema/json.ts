// The escape hatch: args from a raw JSON schema (e.g. made by another tool). Checked only as an object; the
// model's args reach run as sent.

import type { ArgsSchema } from '../types/schema.js'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export function jsonSchemaArgs<T extends Record<string, unknown>>(jsonSchema: Readonly<Record<string, unknown>>): ArgsSchema<T> {
  const safeParse = (value: unknown) => (isObject(value) ? { ok: true as const, value: value as T } : { ok: false as const, error: 'args must be an object' })
  return {
    jsonSchema,
    safeParse,
    parse: value => {
      const result = safeParse(value)
      if (!result.ok) throw new Error(result.error)
      return result.value
    }
  }
}
