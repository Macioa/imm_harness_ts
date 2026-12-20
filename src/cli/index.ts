#!/usr/bin/env node
// The imm-harness CLI. gen writes the schemas file; --watch regenerates on change; --check exits 1 if it is stale.

import { watch } from 'node:fs'
import { checkSchemas, resolveGenOptions, writeSchemas, type GenOptions } from '../gen/index.js'
import { parseArgs, USAGE } from './args.js'

const report = (errors: readonly string[]) => errors.forEach(error => console.error(`  ${error}`))

async function gen(options: Partial<GenOptions>) {
  const result = await writeSchemas(options)
  if (result.errors.length) {
    console.error('imm-harness gen failed:')
    report(result.errors)
    return false
  }
  console.log(`${result.changed ? 'wrote' : 'unchanged'} ${result.out} (${result.types.length} args types)`)
  return true
}

async function check(options: Partial<GenOptions>) {
  const result = await checkSchemas(options)
  report(result.errors)
  if (result.stale) console.error(`${result.out} is out of date: run imm-harness gen`)
  return !result.stale && !result.errors.length
}

function watchMode(input: Partial<GenOptions>) {
  const options = resolveGenOptions(input)
  let timer: NodeJS.Timeout | undefined
  void gen(options)
  watch(options.root, { recursive: true }, (_, file) => {
    if (!file?.endsWith(options.suffix)) return
    clearTimeout(timer)
    timer = setTimeout(() => void gen(options), 100)
  })
  console.log(`watching ${options.root} for *${options.suffix}`)
}

async function main(argv: readonly string[]) {
  const args = parseArgs(argv)
  if (args.command !== 'gen') {
    console.error(USAGE)
    return 1
  }
  if (args.watch) return watchMode(args.options), undefined
  return (await (args.check ? check(args.options) : gen(args.options))) ? 0 : 1
}

main(process.argv.slice(2)).then(
  code => code !== undefined && (process.exitCode = code),
  error => {
    console.error((error as Error).message)
    process.exitCode = 1
  }
)
