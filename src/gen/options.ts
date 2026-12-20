// Generator options: flags over imm-harness.config.json over defaults.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export type GenOptions = {
  // Where to look for tool files, and what paths are relative to.
  readonly root: string
  // Files whose exported args types are read.
  readonly suffix: string
  // Exported interfaces and types whose name ends with this become tool args.
  readonly argsSuffix: string
  // The generated file.
  readonly out: string
  // The module generated code imports the schema helpers from.
  readonly importFrom: string
  // Added to relative type imports: '.js' for NodeNext, '' for bundlers.
  readonly importExtension: string
  // Directory names never searched.
  readonly exclude: readonly string[]
}

export const CONFIG_FILE = 'imm-harness.config.json'

export const DEFAULT_GEN_OPTIONS: Omit<GenOptions, 'root'> = {
  suffix: '.tools.ts',
  argsSuffix: 'Args',
  out: 'src/imm-harness.schemas.ts',
  importFrom: 'imm_harness_ts/schema',
  importExtension: '.js',
  exclude: ['node_modules', 'dist', 'build', '.git']
}

function readConfig(root: string): Partial<GenOptions> {
  const file = resolve(root, CONFIG_FILE)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Partial<GenOptions>) : {}
}

export function resolveGenOptions(options: Partial<GenOptions> = {}): GenOptions {
  const root = resolve(options.root ?? process.cwd())
  return { ...DEFAULT_GEN_OPTIONS, ...readConfig(root), ...options, root }
}
