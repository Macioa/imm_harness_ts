import { describe, expect, it } from 'vitest'
import { createToolRegistry, defineTool, jsonSchemaArgs } from '../src/index.js'
import { echo } from './fakes.js'

const other = defineTool({ name: 'other', description: 'o', args: jsonSchemaArgs({ type: 'object', properties: {} }), examplePrompt: 'try other', run: async () => 1 })

describe('tool registry', () => {
  it('is immutable', () => {
    const a = createToolRegistry([echo])
    const b = a.register(other)
    expect(a.list().map(t => t.name)).toEqual(['echo'])
    expect(b.list().map(t => t.name)).toEqual(['echo', 'other'])
    expect(Object.isFrozen(b)).toBe(true)
  })

  it('refuses a duplicate name', () => {
    expect(() => createToolRegistry([echo, echo])).toThrow('already registered')
  })

  it('disables, enables, filters', () => {
    const r = createToolRegistry([echo, other]).disable('echo')
    expect(r.get('echo')).toBeUndefined()
    expect(r.tools).toHaveLength(2)
    expect(r.enable('echo').has('echo')).toBe(true)
    expect(createToolRegistry([echo, other]).only(['other']).specs().map(s => s.function.name)).toEqual(['other'])
    expect(r.examplePrompts()).toEqual(['try other'])
  })
})
