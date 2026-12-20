import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { afterAll, describe, expect, it } from 'vitest'
import { checkSchemas, generateSchemas, writeSchemas } from '../src/gen/index.js'

const FIXTURES = resolve('test/fixtures')
const fixtureOptions = { root: FIXTURES, out: 'imm-harness.schemas.ts', importFrom: '../../src/schema/index.js' }

const TMP = resolve('test/.tmp')
const project = (name: string, files: Record<string, string>) => {
  const root = join(TMP, name)
  rmSync(root, { recursive: true, force: true })
  mkdirSync(root, { recursive: true })
  for (const [file, text] of Object.entries(files)) writeFileSync(join(root, file), text)
  return { root, out: 'schemas.ts', importFrom: '../../../src/schema/index.js' }
}

afterAll(() => rmSync(TMP, { recursive: true, force: true }))

const diagnostics = (file: string) => {
  const program = ts.createProgram([file], { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, strict: true, noEmit: true, skipLibCheck: true, types: [] })
  return ts.getPreEmitDiagnostics(program).map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
}

describe('imm-harness gen', () => {
  it('the committed fixture schemas are up to date', async () => {
    const { stale, errors } = await checkSchemas(fixtureOptions)
    expect(errors).toEqual([])
    expect(stale).toBe(false)
  })

  it('reports stale output, then writes only on change', async () => {
    const options = project('stale', { 'a.tools.ts': 'export interface AArgs { a: string }' })
    expect((await checkSchemas(options)).stale).toBe(true)
    expect((await writeSchemas(options)).changed).toBe(true)
    expect((await writeSchemas(options)).changed).toBe(false)
    writeFileSync(join(options.root, 'a.tools.ts'), 'export interface AArgs { a: string; b: number }')
    expect((await checkSchemas(options)).stale).toBe(true)
  })

  it('names generic and duplicate args types, and writes nothing', async () => {
    const options = project('errors', {
      'a.tools.ts': 'export interface ListArgs<T> { items: T[] }\nexport interface SameArgs { a: string }',
      'b.tools.ts': 'export interface SameArgs { b: string }'
    })
    const result = await writeSchemas(options)
    expect(result.errors).toEqual(['a.tools.ts:1 ListArgs: generic args types are not supported', 'b.tools.ts:1 SameArgs: already declared in a.tools.ts'])
    expect(result.changed).toBe(false)
  })

  it('the generated file type-checks against its types', async () => {
    const options = project('ok', { 'a.tools.ts': 'export interface AArgs { a: string; b?: number[] }' })
    await writeSchemas(options)
    expect(diagnostics(join(options.root, 'schemas.ts'))).toEqual([])
  })

  it('a schema that drifted from its type fails the type check', async () => {
    const options = project('drift', { 'a.tools.ts': 'export interface AArgs { a: string }' })
    await writeSchemas(options)
    writeFileSync(join(options.root, 'a.tools.ts'), 'export interface AArgs { a: number }')
    expect(diagnostics(join(options.root, 'schemas.ts')).join('\n')).toMatch(/does not satisfy the constraint 'true'/)
  })

  it('ignores types without the args suffix', async () => {
    const { types } = await generateSchemas(fixtureOptions)
    expect(types).toEqual(['EchoArgs', 'FlakyArgs', 'GetWeatherArgs'])
  })
})
