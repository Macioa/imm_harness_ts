import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { immHarness } from '../src/plugin/index.js'

const root = resolve('test/.tmp/plugin')
afterAll(() => rmSync(root, { recursive: true, force: true }))

type Hooks = { buildStart(this: unknown): Promise<void>; watchChange(this: unknown, id: string): Promise<void> }

describe('bundler plugin', () => {
  it('generates on build start and regenerates when a tool file changes', async () => {
    rmSync(root, { recursive: true, force: true })
    mkdirSync(root, { recursive: true })
    const tools = join(root, 'a.tools.ts')
    writeFileSync(tools, 'export interface AArgs { a: string }')
    const hooks = immHarness.raw({ root, out: 'gen.ts' }, { framework: 'rollup' }) as unknown as Hooks
    await hooks.buildStart.call({})
    const out = join(root, 'gen.ts')
    expect(existsSync(out)).toBe(true)
    writeFileSync(tools, 'export interface AArgs { a: string; b: number }')
    await hooks.watchChange.call({}, tools)
    expect(readFileSync(out, 'utf8')).toContain('b: z.number()')
  })

  it('fails the build on a generator error', async () => {
    writeFileSync(join(root, 'a.tools.ts'), 'export interface AArgs<T> { a: T }')
    const hooks = immHarness.raw({ root, out: 'gen.ts' }, { framework: 'rollup' }) as unknown as Hooks
    await expect(hooks.buildStart.call({})).rejects.toThrow('generic args types are not supported')
  })
})
