import { afterEach, describe, expect, test } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import url from 'node:url'
import {
  assertSafeOutputDir,
  buildReleaseDependencies,
  buildReleasePeerDependencies,
  collectBarePackageImports,
  HOST_PROVIDED_EXTENSION_PACKAGES,
  stagePiPackage,
} from '../../scripts/build-pi-package-release.mjs'

const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..')
const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function writeJson(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2))
}

function createFixtureRepo(): string {
  const tmpParent = path.join(repoRoot, 'tmp')
  fs.mkdirSync(tmpParent, { recursive: true })
  const root = fs.mkdtempSync(path.join(tmpParent, 'pi-pkg-test-'))
  tempRoots.push(root)

  writeJson(path.join(root, 'pi/package.json'), {
    name: '@tom-cat/pi-browser-use-extension',
    version: '0.5.0-test',
    description: 'Fixture Pi package',
    type: 'module',
    pi: {
      extensions: ['extensions/index.ts'],
      skills: ['skills'],
    },
    peerDependencies: {
      typebox: '*',
      '@earendil-works/pi-coding-agent': '*',
      '@earendil-works/pi-ai': '*',
      '@earendil-works/pi-agent-core': '*',
      '@earendil-works/pi-tui': '*',
    },
    devDependencies: {
      typebox: '^1.3.7',
    },
  })
  fs.mkdirSync(path.join(root, 'pi/extensions'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'pi/extensions/index.ts'),
    'import { Type } from "typebox";\nimport type { OnlyType } from "not-allowed-at-runtime";\nimport { helper } from "./helper.ts";\nexport const value = Type.Number();\nexport const ok = helper;\n',
  )
  fs.writeFileSync(path.join(root, 'pi/extensions/helper.ts'), 'export const helper = 1;\n')
  fs.writeFileSync(path.join(root, 'pi/extensions/notes.txt'), 'not copied')
  fs.mkdirSync(path.join(root, 'pi/skills'), { recursive: true })
  fs.writeFileSync(path.join(root, 'pi/skills/SKILL.md'), '---\nname: fixture\ndescription: fixture\n---\n')

  writeJson(path.join(root, 'playwriter/package.json'), {
    name: '@tom-cat/pi-browser-runtime',
    version: '0.7.0-test',
    dependencies: {
      '@xmorse/playwright-core': 'workspace:^',
      hono: '^4.12.12',
    },
    devDependencies: {
      'image-size': '^2.0.2',
      vitest: '^4.0.8',
    },
    optionalDependencies: {
      sharp: '^0.34.5',
      '@playwriter/patchright-core': '^1.61.0-playwriter.1',
    },
  })
  fs.mkdirSync(path.join(root, 'playwriter/dist'), { recursive: true })
  fs.writeFileSync(path.join(root, 'playwriter/bin-runtime.js'), "import './dist/runtime-cli.js'\n")
  fs.writeFileSync(
    path.join(root, 'playwriter/dist/runtime-cli.js'),
    "import { Hono } from 'hono';\nexport const app = Hono;\n",
  )
  fs.writeFileSync(
    path.join(root, 'playwriter/dist/managed-executor-worker.js'),
    "import sizeOf from 'image-size';\nexport const size = sizeOf;\n",
  )
  fs.writeFileSync(
    path.join(root, 'playwriter/dist/left-out.test.js'),
    "import { test } from 'vitest';\ntest('noop', () => {});\n",
  )
  const playwrightCoreFiles = [
    'lib/generated/utilityScriptSource.js',
    'lib/generated/injectedScriptSource.js',
    'lib/generated/bindingsControllerSource.js',
    'lib/third_party/lockfile.js',
    'lib/third_party/extract-zip.js',
    'index.mjs',
  ]
  for (const relativePath of playwrightCoreFiles) {
    const target = path.join(root, 'playwright/packages/playwright-core', relativePath)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, '// fixture playwright-core build output\n')
  }
  return root
}

const fakePackPlaywright = ({ vendorDir }: { vendorDir: string }): string => {
  const name = 'xmorse-playwright-core-0.0.0-fixture.tgz'
  fs.mkdirSync(vendorDir, { recursive: true })
  fs.writeFileSync(path.join(vendorDir, name), 'fixture-tarball')
  return name
}

describe('assertSafeOutputDir', () => {
  test('rejects empty, root, home, repoRoot and parent directories of repoRoot', () => {
    expect(() => assertSafeOutputDir({ outDir: '', repoRoot })).toThrow()
    expect(() => assertSafeOutputDir({ outDir: '/', repoRoot })).toThrow()
    expect(() => assertSafeOutputDir({ outDir: os.homedir(), repoRoot })).toThrow()
    expect(() => assertSafeOutputDir({ outDir: repoRoot, repoRoot })).toThrow()
    expect(() => assertSafeOutputDir({ outDir: path.dirname(repoRoot), repoRoot })).toThrow()
  })

  test('accepts dedicated package output directories', () => {
    const target = path.join(repoRoot, 'dist-pi-package')
    expect(assertSafeOutputDir({ outDir: target, repoRoot })).toBe(path.resolve(target))
  })
})

describe('collectBarePackageImports', () => {
  test('collects outer package names across import forms and skips builtins, relative paths and prose', () => {
    const result = collectBarePackageImports({
      files: [
        [
          "import fs from 'node:fs'",
          "import path from 'path'",
          "import { Hono } from 'hono'",
          "import { serve } from '@hono/node-server/dist/index.js'",
          "export { x } from './local.js'",
          "import '/absolute/file.js'",
          "const dynamic = import('hono/jsx')",
          "import 'side-effect-package/sub'",
          "const req = require('required-package/lib')",
          "throw new Error('moved from Chrome restarted because of error')",
          'import("typebox")',
        ].join('\n'),
        "import { Hono } from 'hono'",
      ],
    })
    expect(result).toEqual([
      '@hono/node-server',
      'hono',
      'required-package',
      'side-effect-package',
      'typebox',
    ])
  })
})

describe('buildReleaseDependencies', () => {
  const basePlaywriterPkg = {
    dependencies: {
      '@xmorse/playwright-core': 'workspace:^',
      hono: '^4.12.12',
    },
    devDependencies: {
      'image-size': '^2.0.2',
      vitest: '^4.0.8',
      'workspace-only': 'workspace:^',
    },
    optionalDependencies: {
      sharp: '^0.34.5',
    },
  }

  test('replaces playwright-core with vendor tarball, backfills imported devDeps and keeps optionalDeps', () => {
    const { dependencies, optionalDependencies } = buildReleaseDependencies({
      playwriterPkg: basePlaywriterPkg,
      playwrightCoreTarballName: 'xmorse-playwright-core-1.59.11.tgz',
      bareImports: ['hono', 'image-size', 'sharp'],
    })
    expect(dependencies).toEqual({
      '@xmorse/playwright-core': 'file:./vendor/xmorse-playwright-core-1.59.11.tgz',
      'image-size': '^2.0.2',
      hono: '^4.12.12',
    })
    expect(optionalDependencies).toEqual({ sharp: '^0.34.5' })
  })

  test('rejects host-provided packages in playwriter dependencies or optionalDependencies', () => {
    expect(HOST_PROVIDED_EXTENSION_PACKAGES.size).toBe(10)
    for (const name of HOST_PROVIDED_EXTENSION_PACKAGES) {
      expect(() =>
        buildReleaseDependencies({
          playwriterPkg: { dependencies: { [name]: '^1.0.0' } },
          playwrightCoreTarballName: 'a.tgz',
          bareImports: [],
        }),
      ).toThrow(/Host-provided/)
      expect(() =>
        buildReleaseDependencies({
          playwriterPkg: { dependencies: {}, optionalDependencies: { [name]: '*' } },
          playwrightCoreTarballName: 'a.tgz',
          bareImports: [],
        }),
      ).toThrow(/Host-provided/)
    }
  })

  test('rejects workspace versions in dependencies, imported devDependencies or optionalDependencies', () => {
    expect(() =>
      buildReleaseDependencies({
        playwriterPkg: { dependencies: { other: 'workspace:*' } },
        playwrightCoreTarballName: 'a.tgz',
        bareImports: [],
      }),
    ).toThrow(/workspace/)
    expect(() =>
      buildReleaseDependencies({
        playwriterPkg: basePlaywriterPkg,
        playwrightCoreTarballName: 'a.tgz',
        bareImports: ['workspace-only'],
      }),
    ).toThrow(/workspace/)
    expect(() =>
      buildReleaseDependencies({
        playwriterPkg: { dependencies: {}, optionalDependencies: { bad: 'workspace:^' } },
        playwrightCoreTarballName: 'a.tgz',
        bareImports: [],
      }),
    ).toThrow(/workspace/)
  })
})

describe('stagePiPackage', () => {
  test('stages a complete installable package from a fixture repo and wipes stale output', () => {
    const fixtureRoot = createFixtureRepo()
    const outDir = path.join(fixtureRoot, 'dist-pi-package')
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'stale-file'), 'stale')

    const result = stagePiPackage({
      outDir,
      repoRoot: fixtureRoot,
      packPlaywright: fakePackPlaywright,
    })

    expect(result.playwrightCoreTarballName).toBe('xmorse-playwright-core-0.0.0-fixture.tgz')
    expect(fs.existsSync(path.join(outDir, 'stale-file'))).toBe(false)

    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, 'package.json'), 'utf8'))
    expect(pkg).toMatchObject({
      name: '@tom-cat/pi-browser-use-extension',
      version: '0.5.0-test',
      private: true,
      type: 'module',
      description: 'Fixture Pi package',
      pi: {
        extensions: ['extensions/index.ts'],
        skills: ['skills'],
      },
    })
    expect(pkg.devDependencies).toBeUndefined()
    expect(pkg.peerDependencies).toEqual({
      '@earendil-works/pi-agent-core': '*',
      '@earendil-works/pi-ai': '*',
      '@earendil-works/pi-coding-agent': '*',
      '@earendil-works/pi-tui': '*',
      typebox: '*',
    })
    for (const range of Object.values(pkg.peerDependencies)) {
      expect(range).toBe('*')
    }
    expect(pkg.dependencies).toEqual({
      '@xmorse/playwright-core': 'file:./vendor/xmorse-playwright-core-0.0.0-fixture.tgz',
      'image-size': '^2.0.2',
      hono: '^4.12.12',
    })
    expect(pkg.optionalDependencies).toEqual({
      '@playwriter/patchright-core': '^1.61.0-playwriter.1',
      sharp: '^0.34.5',
    })
    for (const hostName of HOST_PROVIDED_EXTENSION_PACKAGES) {
      expect(pkg.dependencies).not.toHaveProperty(hostName)
      expect(pkg.optionalDependencies).not.toHaveProperty(hostName)
    }

    const gitignore = fs.readFileSync(path.join(outDir, '.gitignore'), 'utf8')
    for (const line of ['/node_modules/', '/runtime/node_modules/', '*.log', '!/vendor/', '!/vendor/*.tgz']) {
      expect(gitignore.split('\n')).toContain(line)
    }

    const readme = fs.readFileSync(path.join(outDir, 'README.md'), 'utf8')
    expect(readme).toContain('0.5.0-test')
    expect(readme).not.toContain('__PI_VERSION__')

    expect(fs.existsSync(path.join(outDir, 'extensions/index.ts'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'extensions/helper.ts'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'extensions/notes.txt'))).toBe(false)
    expect(fs.existsSync(path.join(outDir, 'skills/SKILL.md'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'runtime/dist/runtime-cli.js'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'runtime/bin-runtime.js'))).toBe(true)
    expect(fs.existsSync(path.join(outDir, 'vendor', result.playwrightCoreTarballName))).toBe(true)

    const runtimePkg = JSON.parse(fs.readFileSync(path.join(outDir, 'runtime/package.json'), 'utf8'))
    expect(runtimePkg).toEqual({
      name: '@tom-cat/pi-browser-runtime',
      version: '0.7.0-test',
      private: true,
      type: 'module',
      main: 'dist/index.js',
      bin: { 'pi-browser-runtime': './bin-runtime.js' },
    })
  })

  test('rejects non-whitelisted runtime imports in pi/extensions without wiping outDir', () => {
    const fixtureRoot = createFixtureRepo()
    const outDir = path.join(fixtureRoot, 'out')
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'keep.txt'), 'keep')
    fs.writeFileSync(
      path.join(fixtureRoot, 'pi/extensions/bad.ts'),
      "import { thing } from 'left-pad';\nexport { thing };\n",
    )
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/left-pad/)
    expect(fs.existsSync(path.join(outDir, 'keep.txt'))).toBe(true)
  })

  test('rejects missing relative imports in pi/extensions and missing runtime build outputs', () => {
    const fixtureRoot = createFixtureRepo()
    const outDir = path.join(fixtureRoot, 'out')
    fs.writeFileSync(
      path.join(fixtureRoot, 'pi/extensions/bad-rel.ts'),
      "import { nope } from './does-not-exist.ts';\nexport { nope };\n",
    )
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/does-not-exist\.ts/)

    fs.rmSync(path.join(fixtureRoot, 'pi/extensions/bad-rel.ts'))
    fs.rmSync(path.join(fixtureRoot, 'playwriter/dist/runtime-cli.js'))
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/runtime-cli\.js/)
  })

  test('rejects incomplete playwright-core lib output and leaves existing outDir untouched', () => {
    const fixtureRoot = createFixtureRepo()
    const outDir = path.join(fixtureRoot, 'out')
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'keep.txt'), 'keep')

    const generatedDir = path.join(fixtureRoot, 'playwright/packages/playwright-core/lib/generated')
    fs.rmSync(generatedDir, { recursive: true, force: true })
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/lib\/generated\/utilityScriptSource\.js/)
    expect(fs.readFileSync(path.join(outDir, 'keep.txt'), 'utf8')).toBe('keep')

    fs.mkdirSync(path.join(generatedDir), { recursive: true })
    for (const name of [
      'utilityScriptSource.js',
      'injectedScriptSource.js',
      'bindingsControllerSource.js',
    ]) {
      fs.writeFileSync(path.join(generatedDir, name), '// fixture\n')
    }
    fs.rmSync(path.join(fixtureRoot, 'playwright/packages/playwright-core/lib/third_party/lockfile.js'))
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/lib\/third_party\/lockfile\.js/)
    expect(fs.readFileSync(path.join(outDir, 'keep.txt'), 'utf8')).toBe('keep')

    fs.writeFileSync(
      path.join(fixtureRoot, 'playwright/packages/playwright-core/lib/third_party/lockfile.js'),
      '// fixture\n',
    )
    fs.rmSync(path.join(fixtureRoot, 'playwright/packages/playwright-core/index.mjs'))
    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/playwright-core\/index\.mjs/)
    expect(fs.readFileSync(path.join(outDir, 'keep.txt'), 'utf8')).toBe('keep')
  })

  test('rejects an outDir fixture with only an empty playwright-core lib directory', () => {
    const fixtureRoot = createFixtureRepo()
    fs.rmSync(path.join(fixtureRoot, 'playwright/packages/playwright-core/lib'), {
      recursive: true,
      force: true,
    })
    fs.mkdirSync(path.join(fixtureRoot, 'playwright/packages/playwright-core/lib'), { recursive: true })
    fs.rmSync(path.join(fixtureRoot, 'playwright/packages/playwright-core/index.mjs'))
    const outDir = path.join(fixtureRoot, 'out')
    fs.mkdirSync(outDir)
    fs.writeFileSync(path.join(outDir, 'keep.txt'), 'keep')

    expect(() =>
      stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
    ).toThrow(/generate_injected\.js && node playwright\/packages\/playwright-core\/build\.mjs/)
    expect(fs.readFileSync(path.join(outDir, 'keep.txt'), 'utf8')).toBe('keep')
  })

  test('rejects non-exact @earendil-works imports, mixed runtime imports and template dynamic imports', () => {
    const cases = [
      ["export { x } from '@earendil-works/unknown-pkg'", '@earendil-works/unknown-pkg'],
      ["import { type A, x } from '@earendil-works/fake'; export const y = x;", '@earendil-works/fake'],
      ["import { Compile } from 'typebox/other'; export const y = Compile;", 'typebox/other'],
      ['const mod = import(`typebox`); export const y = mod;', 'template-literal dynamic import'],
    ]
    for (const [source, expected] of cases) {
      const fixtureRoot = createFixtureRepo()
      fs.writeFileSync(path.join(fixtureRoot, 'pi/extensions/extra.ts'), source)
      expect(() =>
        stagePiPackage({
          outDir: path.join(fixtureRoot, 'out'),
          repoRoot: fixtureRoot,
          packPlaywright: fakePackPlaywright,
        }),
      ).toThrow(expected)
    }

    const okRoot = createFixtureRepo()
    fs.writeFileSync(
      path.join(okRoot, 'pi/extensions/extra.ts'),
      "import type { Agent } from '@earendil-works/pi-agent-core';\nimport { Compile } from 'typebox/compile';\nexport const c = Compile;\n",
    )
    expect(() =>
      stagePiPackage({
        outDir: path.join(okRoot, 'out'),
        repoRoot: okRoot,
        packPlaywright: fakePackPlaywright,
      }),
    ).not.toThrow()
  })

  test('rejects undeclared runtime bare imports not present in any playwriter dependency map', () => {
    expect(() =>
      buildReleaseDependencies({
        playwriterPkg: { dependencies: {}, devDependencies: {} },
        playwrightCoreTarballName: 'a.tgz',
        bareImports: ['undeclared-runtime-package'],
      }),
    ).toThrow(/undeclared-runtime-package/)

    const { dependencies } = buildReleaseDependencies({
      playwriterPkg: { dependencies: {}, devDependencies: {} },
      playwrightCoreTarballName: 'a.tgz',
      bareImports: ['fs', 'node:path'],
    })
    expect(dependencies).toEqual({
      '@xmorse/playwright-core': 'file:./vendor/a.tgz',
    })
  })

  test('buildReleasePeerDependencies keeps host peers at "*" and rejects invalid entries', () => {
    const peers = {
      typebox: '*',
      '@earendil-works/pi-ai': '*',
      '@earendil-works/pi-coding-agent': '*',
      '@earendil-works/pi-agent-core': '*',
      '@earendil-works/pi-tui': '*',
    }
    const built = buildReleasePeerDependencies({ peerDependencies: peers })
    expect(Object.keys(built)).toEqual([
      '@earendil-works/pi-agent-core',
      '@earendil-works/pi-ai',
      '@earendil-works/pi-coding-agent',
      '@earendil-works/pi-tui',
      'typebox',
    ])
    expect(Object.values(built)).toEqual(['*', '*', '*', '*', '*'])

    expect(() =>
      buildReleasePeerDependencies({ peerDependencies: { ...peers, typebox: '^1.3.7' } }),
    ).toThrow(/range/)
    expect(() =>
      buildReleasePeerDependencies({ peerDependencies: { ...peers, hono: '*' } }),
    ).toThrow(/HOST_PROVIDED_EXTENSION_PACKAGES/)

    for (const value of [
      { ...peers, typebox: '^1.3.7' },
      { ...peers, zod: '*' },
    ]) {
      const fixtureRoot = createFixtureRepo()
      const piPkgPath = path.join(fixtureRoot, 'pi/package.json')
      const piPkg = JSON.parse(fs.readFileSync(piPkgPath, 'utf8'))
      piPkg.peerDependencies = value
      writeJson(piPkgPath, piPkg)
      const outDir = path.join(fixtureRoot, 'out')
      expect(() =>
        stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright }),
      ).toThrow(/peerDependencies/)
      expect(fs.existsSync(path.join(outDir, 'package.json'))).toBe(false)
    }
  })

  test('rejects host-provided packages in bareImports regardless of devDependencies declaration', () => {
    for (const name of ['typebox', '@earendil-works/pi-ai']) {
      for (const playwriterPkg of [
        { dependencies: {}, devDependencies: { [name]: '^1.3.7' } },
        { dependencies: {}, devDependencies: {} },
      ]) {
        let error: unknown
        try {
          buildReleaseDependencies({
            playwriterPkg,
            playwrightCoreTarballName: 'a.tgz',
            bareImports: [name],
          })
        } catch (caught) {
          error = caught
        }
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toMatch(/host-provided/i)
        expect((error as Error).message).toContain('peerDependencies')
        expect((error as Error).message).not.toContain('add it to playwriter dependencies')
      }
    }
  })

  test('stagePiPackage rejects host packages imported by runtime dist even when in devDependencies', () => {
    for (const declaredInDevDeps of [true, false]) {
      const fixtureRoot = createFixtureRepo()
      const playwriterPkgPath = path.join(fixtureRoot, 'playwriter/package.json')
      const playwriterPkg = JSON.parse(fs.readFileSync(playwriterPkgPath, 'utf8'))
      if (declaredInDevDeps) {
        playwriterPkg.devDependencies.typebox = '^1.3.7'
      }
      writeJson(playwriterPkgPath, playwriterPkg)
      fs.writeFileSync(
        path.join(fixtureRoot, 'playwriter/dist/uses-typebox.js'),
        "import { Type } from 'typebox';\nexport const n = Type.Number();\n",
      )
      const outDir = path.join(fixtureRoot, 'out')
      let error: unknown
      try {
        stagePiPackage({ outDir, repoRoot: fixtureRoot, packPlaywright: fakePackPlaywright })
      } catch (caught) {
        error = caught
      }
      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toMatch(/host-provided/i)
      expect((error as Error).message).not.toContain('add it to playwriter dependencies')
      expect(fs.existsSync(path.join(outDir, 'package.json'))).toBe(false)
    }
  })

  test('stagePiPackage rejects host packages in playwriter dependencies or optionalDependencies', () => {
    for (const field of ['dependencies', 'optionalDependencies']) {
      const fixtureRoot = createFixtureRepo()
      const playwriterPkgPath = path.join(fixtureRoot, 'playwriter/package.json')
      const playwriterPkg = JSON.parse(fs.readFileSync(playwriterPkgPath, 'utf8'))
      playwriterPkg[field]['@sinclair/typebox'] = '*'
      writeJson(playwriterPkgPath, playwriterPkg)
      expect(() =>
        stagePiPackage({
          outDir: path.join(fixtureRoot, 'out'),
          repoRoot: fixtureRoot,
          packPlaywright: fakePackPlaywright,
        }),
      ).toThrow(/Host-provided/)
    }
  })

  test('rejects workspace dependency versions during staging', () => {
    const fixtureRoot = createFixtureRepo()
    const playwriterPkgPath = path.join(fixtureRoot, 'playwriter/package.json')
    const playwriterPkg = JSON.parse(fs.readFileSync(playwriterPkgPath, 'utf8'))
    playwriterPkg.dependencies['bad-workspace-pkg'] = 'workspace:*'
    writeJson(playwriterPkgPath, playwriterPkg)
    expect(() =>
      stagePiPackage({
        outDir: path.join(fixtureRoot, 'out'),
        repoRoot: fixtureRoot,
        packPlaywright: fakePackPlaywright,
      }),
    ).toThrow(/bad-workspace-pkg/)
  })
})
