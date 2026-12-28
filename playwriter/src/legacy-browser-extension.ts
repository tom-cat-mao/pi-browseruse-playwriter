import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { getInstalledPlaywriterPackageDir } from './package-paths.js'

export const LEGACY_EXTENSION_DIST_DIR = 'dist-legacy'

export function parseExtensionRelayPort(source: string): number | null {
  const match = /\bRELAY_PORT\s*=\s*(?:Number\(\s*)?['"]?(\d+)['"]?\s*\)?/.exec(source)
  if (!match) {
    return null
  }
  const port = Number(match[1])
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null
}

export function readExtensionRelayPort({ extensionPath }: { extensionPath: string }): number | null {
  try {
    const source = fs.readFileSync(path.join(extensionPath, 'background.js'), 'utf8')
    return parseExtensionRelayPort(source)
  } catch {
    return null
  }
}

export function getLegacyExtensionBuildPaths({ packageDir }: { packageDir: string }): {
  extensionSourceDir: string
  extensionPath: string
} {
  const extensionSourceDir = path.resolve(packageDir, '..', 'extension')
  return {
    extensionSourceDir,
    extensionPath: path.join(extensionSourceDir, LEGACY_EXTENSION_DIST_DIR),
  }
}

export function findMatchingLegacyExtension({
  candidates,
  port,
}: {
  candidates: string[]
  port: number
}): string | undefined {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid legacy relay port: ${port}`)
  }
  for (const candidate of candidates) {
    if (!fs.existsSync(path.join(candidate, 'manifest.json'))) {
      continue
    }
    if (readExtensionRelayPort({ extensionPath: candidate }) === port) {
      return path.resolve(candidate)
    }
  }
  return undefined
}

export function getLegacyExtensionBuildSpec({ legacyPort }: { legacyPort: number }): {
  distDirName: string
  args: string[]
  displayCommand: string
} {
  if (!Number.isInteger(legacyPort) || legacyPort < 1 || legacyPort > 65535) {
    throw new Error(`Invalid legacy relay port: ${legacyPort}`)
  }
  return {
    distDirName: LEGACY_EXTENSION_DIST_DIR,
    args: ['build:legacy'],
    displayCommand: `PLAYWRITER_PORT=${legacyPort} PLAYWRITER_EXTENSION_DIST=${LEGACY_EXTENSION_DIST_DIR} pnpm build:legacy`,
  }
}

export function resolveLegacyBrowserExtensionPath({
  bundledExtensionPath,
  legacyPort,
  packageDir = getInstalledPlaywriterPackageDir(),
}: {
  bundledExtensionPath: string
  legacyPort: number
  packageDir?: string
}): string {
  const buildSpec = getLegacyExtensionBuildSpec({ legacyPort })
  const { extensionSourceDir, extensionPath } = getLegacyExtensionBuildPaths({ packageDir })
  const bundledPort = readExtensionRelayPort({ extensionPath: bundledExtensionPath })
  const existingMatch = findMatchingLegacyExtension({
    candidates: [bundledExtensionPath, extensionPath],
    port: legacyPort,
  })
  if (existingMatch) {
    return existingMatch
  }
  const commandHint = `Run \`cd ${extensionSourceDir} && ${buildSpec.displayCommand}\` and retry.`

  if (
    !fs.existsSync(path.join(extensionSourceDir, 'package.json')) ||
    !fs.existsSync(path.join(extensionSourceDir, 'scripts', 'build-extension.mjs'))
  ) {
    throw new Error(
      `Bundled extension (${bundledExtensionPath}) targets relay port ${bundledPort ?? 'unknown'}, not legacy relay port ${legacyPort}, and legacy extension source is unavailable. ${commandHint}`,
    )
  }

  const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const result = spawnSync(pnpmCommand, buildSpec.args, {
    cwd: extensionSourceDir,
    env: {
      ...process.env,
      PLAYWRITER_PORT: String(legacyPort),
      PLAYWRITER_EXTENSION_DIST: buildSpec.distDirName,
    },
    stdio: 'pipe',
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    timeout: 120_000,
  })

  if (result.error || result.status !== 0) {
    const detail = [result.error?.message, result.stderr?.trim(), result.stdout?.trim()]
      .filter((part): part is string => Boolean(part))
      .join('\n')
      .slice(-4000)
    throw new Error(
      `Failed to build legacy extension for relay port ${legacyPort} (${buildSpec.displayCommand}): ${detail || `exit status ${result.status}`}`,
    )
  }

  if (!fs.existsSync(path.join(extensionPath, 'manifest.json')) || readExtensionRelayPort({ extensionPath }) !== legacyPort) {
    throw new Error(
      `Legacy extension build did not produce a matching extension at ${extensionPath} for port ${legacyPort}. ${commandHint}`,
    )
  }

  return extensionPath
}
