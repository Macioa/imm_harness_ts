// Tool constructors. defineTool infers the run's args from its zod schema.

import type { z } from 'zod'
import type { DataTool, FunctionalRole, FunctionalTool } from '../../types/tools.js'

export const defineTool = <A extends z.ZodObject, C = unknown>(tool: Omit<DataTool<A, C>, 'kind'>): DataTool<A, C> => ({ kind: 'data', ...tool })

export const defineFunctionalTool = (role: FunctionalRole, tool: Omit<FunctionalTool, 'kind' | 'role'>): FunctionalTool => ({
  kind: 'functional',
  role,
  ...tool
})
