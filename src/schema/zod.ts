// The one place zod is turned into an ArgsSchema. Internal: the harness and generated files use it, users don't.

import { z } from 'zod'
import type { ArgsSchema } from '../types/schema.js'

const message = (error: z.ZodError) => z.prettifyError(error)

export function fromZod<T>(schema: z.ZodType<T>): ArgsSchema<T> {
  let json: Record<string, unknown> | undefined
  return {
    get jsonSchema() {
      return (json ??= z.toJSONSchema(schema) as Record<string, unknown>)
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
