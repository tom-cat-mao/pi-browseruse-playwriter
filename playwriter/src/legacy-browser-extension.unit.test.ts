import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { getBrowserExtensionArgs, getBrowserLaunchArgs } from './browser-launch.js'
import {
  getLegacyExtensionBuildPaths,
  getLegacyExtensionBuildSpec,
  parseExtensionRelayPort,
  resolveLegacyBrowserExtensionPath,
} from './legacy-browser-extension.js'
import { getBundledExtensionPath } from './package-paths.js'
import { ALLOWED_EXTENSION_IDS, FORK_EXTENSION_IDS } from './utils.js'
import { makeTestTmpDir, removeTestTmpDir } from './test-tmp.js'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = makeTestTmpDir('legacy-extension-')
  tempDirs.push(dir)
  return dir
}

function writeExtension({ extensionPath, port }: { extensionPath: string; port: number }): void {
  fs.mkdirSync(extensionPath, { recursive: true })
  fs.writeFileSync(path.join(extensionPath, 'manifest.json'), '{}\n')
  fs.writeFileSync(path.join(extensionPath, 'background.js'), `const RELAY_PORT = ${port};\n`)
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    removeTestTmpDir(dir)
  }
})

describe('browser extension launch flags', () => {
  it('allowlists the fork extension ID alongside legacy IDs', () => {
    expect(ALLOWED_EXTENSION_IDS).toEqual(expect.arrayContaining(FORK_EXTENSION_IDS))
    expect(FORK_EXTENSION_IDS).toContain('eeklahpecooapnailfaebkjjembkjhhg')

    const args = getBrowserExtensionArgs({ extensionPath: './extension' })
    for (const id of ALLOWED_EXTENSION_IDS) {
      expect(args).toContain(`--allowlisted-extension-id=${id}`)
    }
    expect(args).toContain(`--load-extension=${path.resolve('./extension')}`)
    expect(args).toContain(`--disable-extensions-except=${path.resolve('./extension')}`)

    const launchArgs = getBrowserLaunchArgs({ extensionPath: './extension', userDataDir: './profile', headless: true })
    expect(launchArgs).toContain('--allowlisted-extension-id=eeklahpecooapnailfaebkjjembkjhhg')
    expect(launchArgs).toContain('--headless=new')
  })
})

describe('legacy extension port parsing and paths', () => {
  it('parses bundled and Vite-generated RELAY_PORT assignments', () => {
    expect(parseExtensionRelayPort('const RELAY_PORT = 19988;')).toBe(19988)
    expect(parseExtensionRelayPort('const RELAY_PORT = Number(21001) || 19988;')).toBe(21001)
    expect(parseExtensionRelayPort('const RELAY_PORT = "21002";')).toBe(21002)
    expect(parseExtensionRelayPort('const OTHER_PORT = 1234;')).toBeNull()
    expect(parseExtensionRelayPort('const RELAY_PORT = 70000;')).toBeNull()
  })

  it('builds into isolated dist-legacy without touching dist', () => {
    const packageDir = path.join('/repo', 'playwriter')
    const paths = getLegacyExtensionBuildPaths({ packageDir })
    expect(paths.extensionSourceDir).toBe(path.resolve('/repo/extension'))
    expect(paths.extensionPath).toBe(path.resolve('/repo/extension/dist-legacy'))

    const spec = getLegacyExtensionBuildSpec({ legacyPort: 21188 })
    expect(spec.distDirName).toBe('dist-legacy')
    expect(spec.args).toEqual(['build:legacy'])
    expect(spec.displayCommand).toContain('PLAYWRITER_PORT=21188')
    expect(spec.displayCommand).toContain('PLAYWRITER_EXTENSION_DIST=dist-legacy')
  })
})

describe('resolveLegacyBrowserExtensionPath', () => {
  it('uses the bundled extension directly when its port matches', () => {
    const root = makeTempDir()
    const bundled = path.join(root, 'bundled')
    writeExtension({ extensionPath: bundled, port: 21288 })

    expect(resolveLegacyBrowserExtensionPath({ bundledExtensionPath: bundled, legacyPort: 21288, packageDir: root })).toBe(
      bundled,
    )
  })

  it('reuses an existing matching dist-legacy build before running a build', () => {
    const root = makeTempDir()
    const packageDir = path.join(root, 'playwriter')
    const bundled = path.join(packageDir, 'dist', 'extension')
    writeExtension({ extensionPath: bundled, port: 19989 })

    const legacy = path.join(root, 'extension', 'dist-legacy')
    writeExtension({ extensionPath: legacy, port: 21388 })
    fs.mkdirSync(path.join(root, 'extension', 'scripts'), { recursive: true })
    fs.writeFileSync(path.join(root, 'extension', 'package.json'), '{}\n')

    const resolved = resolveLegacyBrowserExtensionPath({ bundledExtensionPath: bundled, legacyPort: 21388, packageDir })
    expect(resolved).toBe(legacy)
    expect(fs.readFileSync(path.join(bundled, 'background.js'), 'utf8')).toContain('19989')
  })

  it('fails fast with an explicit build command instead of loading a mismatched extension', () => {
    const root = makeTempDir()
    const packageDir = path.join(root, 'playwriter')
    const bundled = path.join(packageDir, 'dist', 'extension')
    writeExtension({ extensionPath: bundled, port: 19989 })

    expect(() => {
      resolveLegacyBrowserExtensionPath({ bundledExtensionPath: bundled, legacyPort: 21488, packageDir })
    }).toThrow(/PLAYWRITER_PORT=21488[\s\S]*pnpm build:legacy/)
  })

  it('resolves the real built fork extension port consistently', () => {
    const bundled = getBundledExtensionPath()
    const resolved = resolveLegacyBrowserExtensionPath({ bundledExtensionPath: bundled, legacyPort: 19989 })
    expect(resolved).toBe(bundled)
  })
})
