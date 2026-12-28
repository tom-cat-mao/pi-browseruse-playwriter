import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import url from 'node:url'

export type NodeEntrySpawnSpec = { command: string; args: string[] }

const typescriptExtensions = new Set(['.ts', '.mts', '.cts'])

function isTypeScriptEntry(entryPath: string): boolean {
  return typescriptExtensions.has(path.extname(entryPath).toLowerCase())
}

function findTsxCliPath(entryPath: string): string | null {
  const requireFromEntry = createRequire(path.resolve(entryPath))
  try {
    const resolved = requireFromEntry.resolve('tsx/cli')
    if (fs.existsSync(resolved)) {
      return resolved
    }
  } catch {
    // Fall back to resolving from this module below.
  }
  const requireFromHere = createRequire(url.fileURLToPath(import.meta.url))
  try {
    const resolved = requireFromHere.resolve('tsx/cli')
    if (fs.existsSync(resolved)) {
      return resolved
    }
  } catch {
    return null
  }
  return null
}

function getInheritedLoaderArgs(): string[] {
  const execArgv = process.execArgv
  const loaderArgs: string[] = []
  const separateFlags = new Set(['--import', '--loader', '-r', '--require'])
  const inlinePrefixes = ['--import=', '--loader=', '--require=']
  for (let index = 0; index < execArgv.length; index++) {
    const argument = execArgv[index]
    if (separateFlags.has(argument)) {
      loaderArgs.push(argument)
      const next = execArgv[index + 1]
      if (next !== undefined && !next.startsWith('-')) {
        loaderArgs.push(next)
        index++
      }
    } else if (inlinePrefixes.some((prefix) => argument.startsWith(prefix))) {
      loaderArgs.push(argument)
    }
  }
  return loaderArgs
}

export function resolveNodeEntrySpawnSpec({
  entryPath,
  extraArgs = [],
}: {
  entryPath: string
  extraArgs?: string[]
}): NodeEntrySpawnSpec {
  if (!isTypeScriptEntry(entryPath)) {
    return { command: process.execPath, args: [entryPath, ...extraArgs] }
  }
  const tsxCliPath = findTsxCliPath(entryPath)
  if (tsxCliPath) {
    return { command: process.execPath, args: [tsxCliPath, entryPath, ...extraArgs] }
  }
  const loaderArgs = getInheritedLoaderArgs()
  if (loaderArgs.length > 0) {
    return { command: process.execPath, args: [...loaderArgs, entryPath, ...extraArgs] }
  }
  throw new Error(
    `Cannot run TypeScript entry ${entryPath}: tsx could not be resolved from the entry or playwriter, and no TypeScript loader (--import/--loader/-r/--require) is present in process.execArgv`,
  )
}

export function resolveRuntimeScriptSpawnSpec({
  jsEntryPath,
  tsEntryPath,
  extraArgs = [],
}: {
  jsEntryPath: string
  tsEntryPath: string
  extraArgs?: string[]
}): NodeEntrySpawnSpec {
  if (fs.existsSync(jsEntryPath)) {
    return resolveNodeEntrySpawnSpec({ entryPath: jsEntryPath, extraArgs })
  }
  return resolveNodeEntrySpawnSpec({ entryPath: tsEntryPath, extraArgs })
}
