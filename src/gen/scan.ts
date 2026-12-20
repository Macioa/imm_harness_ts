// The tool files under root, sorted so output is stable.

import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { GenOptions } from './options.js'

export function findToolFiles({ root, suffix, exclude, out }: GenOptions): string[] {
  const outFile = resolve(root, out)
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return exclude.includes(entry.name) ? [] : walk(path)
      return entry.isFile() && entry.name.endsWith(suffix) && resolve(path) !== outFile ? [path] : []
    })
  return walk(root).sort()
}
