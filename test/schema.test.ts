import { describe, expect, expectTypeOf, it } from 'vitest'
import { createHarness, defineTool, jsonSchemaArgs, MissingSchemaError, toolkit, type ToolContext } from '../src/index.js'
import { echo, fakeConnection, finish } from './fakes.js'

describe('tools from generated schemas', () => {
  const weather = defineTool('GetWeatherArgs', { name: 'get_weather', run: async ({ city, days }) => `${city}:${days}` })

  it('types run args from the TS type', () => {
    expectTypeOf(weather.run).parameter(0).toEqualTypeOf<{ city: string; units?: 'c' | 'f'; days: number; near?: { lat: number; lng: number } }>()
    // @ts-expect-error not an args type in the registry
    defineTool('NopeArgs', { name: 'x', run: async () => 1 })
  })

  it('takes description, example and field docs from JSDoc', () => {
    expect(weather.description).toBe('Current weather for a city.')
    expect(weather.examplePrompt).toBe('Is it raining in Lisbon?')
    expect(weather.args.jsonSchema).toMatchObject({
      required: ['city', 'days'],
      properties: { city: { type: 'string', description: 'The city name' }, days: { minimum: 1 }, units: { type: 'string', enum: ['c', 'f'], description: 'Temperature units' } }
    })
  })

  it('writes no const or literal anyOf, which some providers reject', () => {
    expect(JSON.stringify(weather.args.jsonSchema)).not.toMatch(/"const"|"anyOf"/)
  })

  it('validates the model args against the schema', async () => {
    const tool = defineTool('GetWeatherArgs', { name: 'w', run: async args => args })
    expect(tool.args.safeParse({ city: 'Lisbon', days: 0 }).ok).toBe(false)
    expect(tool.args.parse({ city: 'Lisbon', days: 2, extra: 1 })).toEqual({ city: 'Lisbon', days: 2 })
  })

  it('runs end to end', async () => {
    const { connection, requests } = fakeConnection('m', [{ ...finish('x'), toolCalls: [{ id: '1', name: 'get_weather', args: { city: 'Oslo', days: 1 } }] }, finish('done')])
    const harness = createHarness({ connections: [connection], tools: [weather] })
    expect(await harness.run('q')).toBe('done')
    expect(harness.getState().run.toolCalls['get_weather({"city":"Oslo","days":1})']).toEqual({ ok: true, result: 'Oslo:1' })
    expect(requests[0]?.tools?.[0]?.function.description).toBe('Current weather for a city.')
  })

  it('a missing schema fails at startup, not mid-run', () => {
    const ghost = defineTool('Ghost' as 'EchoArgs', { name: 'ghost', run: async () => 1 })
    expect(() => createHarness({ connections: [fakeConnection('m', []).connection], tools: [ghost] })).toThrow(MissingSchemaError)
  })

  it('toolkit types ctx.app', () => {
    const { defineTool: define } = toolkit<{ apiKey: string }>()
    const tool = define('EchoArgs', { name: 'e', run: async (_, ctx) => ctx.app.apiKey })
    expectTypeOf(tool.run).parameter(1).toEqualTypeOf<ToolContext<{ apiKey: string }>>()
  })

  it('jsonSchemaArgs is the escape hatch', async () => {
    const raw = defineTool({ name: 'raw', description: 'r', args: jsonSchemaArgs<{ q: string }>({ type: 'object', properties: { q: { type: 'string' } } }), run: async ({ q }) => q })
    expect(raw.args.safeParse('nope').ok).toBe(false)
    expect(raw.args.parse({ q: 'a' })).toEqual({ q: 'a' })
    expect(echo.description).toBe('Echoes the text back in capitals.')
  })
})
