// A tool as the model sees it: name, description and JSON-schema args.

import { z } from 'zod'
import type { ToolSpec } from '../../types/messages.js'

export const toToolSpec = ({ name, description, args }: { name: string; description: string; args: z.ZodObject }): ToolSpec => ({
  type: 'function',
  function: { name, description, parameters: z.toJSONSchema(args) }
})
