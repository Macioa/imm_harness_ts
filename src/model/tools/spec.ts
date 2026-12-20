// A tool as the model sees it: name, description and JSON-schema args.

import type { ToolSpec } from '../../types/messages.js'
import type { ArgsSchema } from '../../types/schema.js'

export const toToolSpec = ({ name, description, args }: { name: string; description: string; args: ArgsSchema<unknown> }): ToolSpec => ({
  type: 'function',
  function: { name, description, parameters: args.jsonSchema }
})
