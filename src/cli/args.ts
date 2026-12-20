// imm-harness gen [--root dir] [--suffix .tools.ts] [--args-suffix Args] [--out file] [--import-from module]
//                 [--import-extension .js] [--watch] [--check]

import type { GenOptions } from '../gen/options.js'

export type CliArgs = { readonly command: string | undefined; readonly watch: boolean; readonly check: boolean; readonly options: Partial<GenOptions> }

const FLAGS: Readonly<Record<string, keyof GenOptions>> = {
  '--root': 'root',
  '--suffix': 'suffix',
  '--args-suffix': 'argsSuffix',
  '--out': 'out',
  '--import-from': 'importFrom',
  '--import-extension': 'importExtension'
}

export function parseArgs(argv: readonly string[]): CliArgs {
  const [command, ...rest] = argv
  const options: Record<string, string> = {}
  let watch = false
  let check = false
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i]!
    if (flag === '--watch') watch = true
    else if (flag === '--check') check = true
    else if (FLAGS[flag] && rest[i + 1] !== undefined) options[FLAGS[flag]] = rest[++i]!
    else throw new Error(`unknown option: ${flag}`)
  }
  return { command, watch, check, options }
}

export const USAGE = `usage: imm-harness gen [--watch | --check] [--root dir] [--out file] [--suffix .tools.ts]
                        [--args-suffix Args] [--import-from module] [--import-extension .js]`
