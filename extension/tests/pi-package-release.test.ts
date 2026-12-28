import { afterEach, describe, expect, test } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import url from 'node:url'
import {
  assertSafeOutputDir,
  buildReleaseDependencies,
  collectBarePackageImports,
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
  fs.mkdirSync(path.join(root, 'playwright/packages/playwright-core/lib'), { recursive: true })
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

  test('replaces playwright-core with vendor tarball, backfills imported devDeps and typebox, keeps optionalDeps', () => {
    const { dependencies, optionalDependencies } = buildReleaseDependencies({
      playwriterPkg: basePlaywriterPkg,
      playwrightCoreTarballName: 'xmorse-playwright-core-1.59.11.tgz',
      bareImports: ['hono', 'image-size', 'vitest-not-imported-check-excluded', 'sharp'],
      typeboxVersion: '^1.3.7',
    })
    expect(dependencies).toEqual({
      '@xmorse/playwright-core': 'file:./vendor/xmorse-playwright-core-1.59.11.tgz',
      'image-size': '^2.0.2',
      hono: '^4.12.12',
      typebox: '^1.3.7',
    })
    expect(optionalDependencies).toEqual({ sharp: '^0.34.5' })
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
    expect(pkg.peerDependencies).toBeUndefined()
    expect(pkg.dependencies).toEqual({
      '@xmorse/playwright-core': 'file:./vendor/xmorse-playwright-core-0.0.0-fixture.tgz',
      'image-size': '^2.0.2',
      hono: '^4.12.12',
      typebox: '^1.3.7',
    })
    expect(pkg.optionalDependencies).toEqual({
      '@playwriter/patchright-core': '^1.61.0-playwriter.1',
      sharp: '^0.34.5',
    })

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
