import { describe, expect, it } from 'vitest'
import { parseArgs } from '../src/cli/args.js'

describe('cli args', () => {
  it('parses gen flags', () => {
    expect(parseArgs(['gen', '--check', '--out', 'x.ts', '--import-extension', ''])).toEqual({ command: 'gen', watch: false, check: true, options: { out: 'x.ts', importExtension: '' } })
  })
  it('refuses unknown flags', () => {
    expect(() => parseArgs(['gen', '--nope'])).toThrow('unknown option')
  })
})
