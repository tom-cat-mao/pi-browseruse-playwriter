import childProcess from 'node:child_process'
import fs from 'node:fs'
import module from 'node:module'
import os from 'node:os'
import path from 'node:path'
import url from 'node:url'

const scriptDir = path.dirname(url.fileURLToPath(import.meta.url))
const defaultRepoRoot = path.resolve(scriptDir, '..')
const builtinModules = new Set(module.builtinModules)
const packageNamePattern = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const bareImportPattern =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]/g
const HOST_PROVIDED_EXTENSION_PACKAGES = new Set([
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  '@earendil-works/pi-coding-agent',
  '@earendil-works/pi-tui',
  '@mariozechner/pi-agent-core',
  '@mariozechner/pi-ai',
  '@mariozechner/pi-coding-agent',
  '@mariozechner/pi-tui',
  '@sinclair/typebox',
  'typebox',
])

function assertSafeOutputDir({ outDir, repoRoot }) {
  if (typeof outDir !== 'string' || outDir.trim() === '') {
    throw new Error('Output directory must be a non-empty path')
  }
  const resolvedOut = path.resolve(outDir)
  const resolvedRoot = path.resolve(repoRoot)
  const forbidden = new Set([
    path.parse(resolvedOut).root,
    resolvedRoot,
    path.resolve(os.homedir()),
  ])
  if (forbidden.has(resolvedOut)) {
    throw new Error(`Refusing to remove unsafe output directory: ${resolvedOut}`)
  }
  if (resolvedRoot.startsWith(`${resolvedOut}${path.sep}`)) {
    throw new Error(`Refusing output directory that contains the repository: ${resolvedOut}`)
  }
  return resolvedOut
}

function toOuterPackageName(specifier) {
  if (
    typeof specifier !== 'string' ||
    specifier.length === 0 ||
    specifier.startsWith('node:') ||
    specifier.startsWith('.') ||
    specifier.startsWith('/')
  ) {
    return null
  }
  const parts = specifier.split('/')
  const outer = specifier.startsWith('@') && parts.length >= 2 ? parts.slice(0, 2).join('/') : parts[0]
  if (!packageNamePattern.test(outer) || builtinModules.has(outer)) {
    return null
  }
  return outer
}

function collectBarePackageImports({ files }) {
  const names = new Set()
  for (const source of files) {
    for (const match of source.matchAll(bareImportPattern)) {
      const outer = toOuterPackageName(match[1])
      if (outer !== null) {
        names.add(outer)
      }
    }
  }
  return Array.from(names).sort((left, right) => {
    return left.localeCompare(right)
  })
}

function assertNoWorkspaceVersion({ name, version }) {
  if (typeof version === 'string' && version.includes('workspace:')) {
    throw new Error(`Unsupported workspace version for runtime dependency "${name}": ${version}`)
  }
}

function assertNotHostProvided({ name, field, sourceLabel }) {
  if (HOST_PROVIDED_EXTENSION_PACKAGES.has(name)) {
    throw new Error(
      `Host-provided extension package "${name}" cannot be included in runtime ${field} (from ${sourceLabel}); it is provided by the host and must be declared in peerDependencies with "*" instead`,
    )
  }
}

function buildReleaseDependencies({
  playwriterPkg,
  playwrightCoreTarballName,
  bareImports,
}) {
  const dependencies = {}
  for (const [name, version] of Object.entries(playwriterPkg.dependencies || {})) {
    assertNotHostProvided({ name, field: 'dependencies', sourceLabel: 'playwriter' })
    if (name === '@xmorse/playwright-core') {
      continue
    }
    assertNoWorkspaceVersion({ name, version })
    dependencies[name] = version
  }
  dependencies['@xmorse/playwright-core'] = `file:./vendor/${playwrightCoreTarballName}`

  for (const name of bareImports) {
    assertNotHostProvided({ name, field: 'dependencies', sourceLabel: 'runtime bare import' })
    if (
      name === '@xmorse/playwright-core' ||
      name.startsWith('node:') ||
      builtinModules.has(name) ||
      dependencies[name] !== undefined ||
      playwriterPkg.optionalDependencies?.[name] !== undefined
    ) {
      continue
    }
    const devVersion = playwriterPkg.devDependencies?.[name]
    if (devVersion !== undefined) {
      assertNoWorkspaceVersion({ name, version: devVersion })
      dependencies[name] = devVersion
      continue
    }
    throw new Error(
      `Found runtime external dependency "${name}" in runtime/dist that is not declared in playwriter dependencies/optionalDependencies/devDependencies; add it to playwriter dependencies or confirm its source`,
    )
  }

  const optionalDependencies = {}
  for (const [name, version] of Object.entries(playwriterPkg.optionalDependencies || {})) {
    assertNotHostProvided({ name, field: 'optionalDependencies', sourceLabel: 'playwriter' })
    assertNoWorkspaceVersion({ name, version })
    optionalDependencies[name] = version
  }

  return {
    dependencies: sortObjectKeys(dependencies),
    optionalDependencies: sortObjectKeys(optionalDependencies),
  }
}

function buildReleasePeerDependencies({ peerDependencies }) {
  const result = {}
  for (const [name, range] of Object.entries(peerDependencies || {})) {
    if (!HOST_PROVIDED_EXTENSION_PACKAGES.has(name)) {
      throw new Error(
        `pi peerDependencies entry "${name}" is not in HOST_PROVIDED_EXTENSION_PACKAGES`,
      )
    }
    if (range !== '*') {
      throw new Error(
        `pi peerDependencies entry "${name}" must have range "*", got ${JSON.stringify(range)}`,
      )
    }
    result[name] = range
  }
  return sortObjectKeys(result)
}

function sortObjectKeys(object) {
  return Object.fromEntries(
    Object.entries(object).sort(([left], [right]) => {
      return left.localeCompare(right)
    }),
  )
}

function collectRelativeFiles({ directory, filter }) {
  if (!fs.existsSync(directory)) {
    return []
  }
  const results = []
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectRelativeFiles({ directory: fullPath, filter }))
    } else if (entry.isFile() && filter(fullPath)) {
      results.push(fullPath)
    }
  }
  return results.sort()
}

function isTypeOnlyImportClause(clause) {
  const trimmed = clause.trim()
  if (trimmed.startsWith('type ') || trimmed === 'type') {
    return true
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const specifiers = trimmed
      .slice(1, -1)
      .split(',')
      .map((entry) => {
        return entry.trim()
      })
      .filter((entry) => {
        return entry.length > 0
      })
    return specifiers.length > 0 && specifiers.every((entry) => {
      return entry.startsWith('type ')
    })
  }
  return false
}

const allowedExtensionHostSpecifiers = new Set([
  '@earendil-works/pi-coding-agent',
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  '@earendil-works/pi-tui',
  'typebox',
  'typebox/compile',
  'typebox/value',
])

function assertExtensionRuntimeImports({ extensionsDir }) {
  const allowedPackages = (specifier) => {
    return (
      specifier.startsWith('node:') ||
      specifier.startsWith('./') ||
      specifier.startsWith('../') ||
      allowedExtensionHostSpecifiers.has(specifier)
    )
  }

  const violations = []
  const files = fs
    .readdirSync(extensionsDir)
    .filter((fileName) => {
      return fileName.endsWith('.ts')
    })
    .map((fileName) => {
      return path.join(extensionsDir, fileName)
    })

  for (const filePath of files) {
    const source = fs.readFileSync(filePath, 'utf8')
    const staticPattern =
      /\b(?:import|export)\s+([^'";]*?)\s+from\s*['"]([^'"]+)['"]/g
    const checkedSpecifiers = []
    for (const match of source.matchAll(staticPattern)) {
      if (!isTypeOnlyImportClause(match[1])) {
        checkedSpecifiers.push(match[2])
      }
    }
    const otherPattern =
      /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s*['"]([^'"]+)['"]/g
    for (const match of source.matchAll(otherPattern)) {
      checkedSpecifiers.push(match[1] || match[2])
    }

    if (/\b(?:import|require)\s*\(\s*`/.test(source)) {
      violations.push(
        `${path.basename(filePath)} uses a template-literal dynamic import/require(...) that cannot be statically verified`,
      )
    }

    for (const specifier of checkedSpecifiers) {
      if (!allowedPackages(specifier)) {
        violations.push(`${path.basename(filePath)} imports runtime package "${specifier}"`)
        continue
      }
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const target = path.resolve(path.dirname(filePath), specifier)
        if (!fs.existsSync(target) && !fs.existsSync(`${target}.ts`)) {
          violations.push(`${path.basename(filePath)} imports missing relative file "${specifier}"`)
        }
      }
    }
  }

  if (violations.length > 0) {
    throw new Error(
      `pi/extensions contains imports that cannot be resolved in the prebuilt Pi package:\n${violations.join('\n')}`,
    )
  }
}

function defaultPackPlaywright({ repoRoot, vendorDir }) {
  const playwrightDir = path.join(repoRoot, 'playwright', 'packages', 'playwright-core')
  const stdout = childProcess.execFileSync(
    'npm',
    ['pack', '--ignore-scripts', '--pack-destination', vendorDir],
    {
      cwd: playwrightDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout: 180000,
    },
  )
  const lines = stdout.trim().split('\n').map((line) => {
    return line.trim()
  }).filter((line) => {
    return line.length > 0
  })
  const tarballName = lines[lines.length - 1]
  if (!tarballName || !tarballName.endsWith('.tgz') || path.basename(tarballName) !== tarballName) {
    throw new Error(`Unexpected npm pack output for playwright-core: ${stdout}`)
  }
  return tarballName
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`)
}

function assertPreconditions({ repoRoot }) {
  const checks = [
    { relative: 'playwriter/dist/runtime-cli.js', hint: 'run pnpm --filter @tom-cat/pi-browser-runtime build' },
    {
      relative: 'playwriter/dist/managed-executor-worker.js',
      hint: 'run pnpm --filter @tom-cat/pi-browser-runtime build',
    },
    {
      relative: 'playwright/packages/playwright-core/lib',
      hint: 'run node playwright/utils/generate_injected.js && node playwright/packages/playwright-core/build.mjs',
    },
    ...[
      'lib/generated/utilityScriptSource.js',
      'lib/generated/injectedScriptSource.js',
      'lib/generated/bindingsControllerSource.js',
      'lib/third_party',
      'lib/third_party/lockfile.js',
      'lib/third_party/extract-zip.js',
      'index.mjs',
    ].map((relativePath) => {
      return {
        relative: `playwright/packages/playwright-core/${relativePath}`,
        hint: 'run node playwright/utils/generate_injected.js && node playwright/packages/playwright-core/build.mjs',
      }
    }),
    { relative: 'playwriter/bin-runtime.js', hint: 'missing playwriter/bin-runtime.js' },
    { relative: 'pi/package.json', hint: 'missing pi/package.json' },
    { relative: 'pi/extensions', hint: 'missing pi/extensions' },
    { relative: 'pi/skills', hint: 'missing pi/skills' },
  ]
  for (const check of checks) {
    const target = path.join(repoRoot, check.relative)
    if (!fs.existsSync(target)) {
      throw new Error(`Missing ${check.relative} (${check.hint}) before packaging the Pi release`)
    }
  }
}

function stagePiPackage({ outDir, repoRoot, packPlaywright = defaultPackPlaywright }) {
  const resolvedRoot = path.resolve(repoRoot)
  const resolvedOut = assertSafeOutputDir({ outDir, repoRoot: resolvedRoot })
  assertPreconditions({ repoRoot: resolvedRoot })

  const extensionsDir = path.join(resolvedRoot, 'pi', 'extensions')
  assertExtensionRuntimeImports({ extensionsDir })

  const piPkg = readJson(path.join(resolvedRoot, 'pi', 'package.json'))
  const playwriterPkg = readJson(path.join(resolvedRoot, 'playwriter', 'package.json'))

  fs.rmSync(resolvedOut, { recursive: true, force: true })
  fs.mkdirSync(path.join(resolvedOut, 'extensions'), { recursive: true })
  fs.mkdirSync(path.join(resolvedOut, 'runtime'), { recursive: true })
  fs.mkdirSync(path.join(resolvedOut, 'vendor'), { recursive: true })

  for (const fileName of fs.readdirSync(extensionsDir)) {
    if (fileName.endsWith('.ts')) {
      fs.copyFileSync(
        path.join(extensionsDir, fileName),
        path.join(resolvedOut, 'extensions', fileName),
      )
    }
  }
  fs.cpSync(path.join(resolvedRoot, 'pi', 'skills'), path.join(resolvedOut, 'skills'), {
    recursive: true,
  })
  fs.cpSync(path.join(resolvedRoot, 'playwriter', 'dist'), path.join(resolvedOut, 'runtime', 'dist'), {
    recursive: true,
  })
  fs.copyFileSync(
    path.join(resolvedRoot, 'playwriter', 'bin-runtime.js'),
    path.join(resolvedOut, 'runtime', 'bin-runtime.js'),
  )

  writeJson(path.join(resolvedOut, 'runtime', 'package.json'), {
    name: playwriterPkg.name,
    version: playwriterPkg.version,
    private: true,
    type: 'module',
    main: 'dist/index.js',
    bin: {
      'pi-browser-runtime': './bin-runtime.js',
    },
  })

  const vendorDir = path.join(resolvedOut, 'vendor')
  const playwrightCoreTarballName = packPlaywright({ repoRoot: resolvedRoot, vendorDir })
  if (
    typeof playwrightCoreTarballName !== 'string' ||
    !playwrightCoreTarballName.endsWith('.tgz') ||
    path.basename(playwrightCoreTarballName) !== playwrightCoreTarballName ||
    !fs.existsSync(path.join(vendorDir, playwrightCoreTarballName))
  ) {
    throw new Error(`packPlaywright did not produce a valid tarball name in vendor/: ${playwrightCoreTarballName}`)
  }

  const stagedDistDir = path.join(resolvedOut, 'runtime', 'dist')
  const runtimeJsFiles = collectRelativeFiles({
    directory: stagedDistDir,
    filter: (filePath) => {
      return filePath.endsWith('.js') && !/\.(?:test|spec)\.js$/.test(filePath)
    },
  }).map((filePath) => {
    return fs.readFileSync(filePath, 'utf8')
  })
  const bareImports = collectBarePackageImports({ files: runtimeJsFiles })
  const { dependencies, optionalDependencies } = buildReleaseDependencies({
    playwriterPkg,
    playwrightCoreTarballName,
    bareImports,
  })
  const peerDependencies = buildReleasePeerDependencies({
    peerDependencies: piPkg.peerDependencies,
  })

  writeJson(path.join(resolvedOut, 'package.json'), {
    name: piPkg.name,
    version: piPkg.version,
    private: true,
    type: 'module',
    description: piPkg.description,
    pi: structuredClone(piPkg.pi),
    dependencies,
    optionalDependencies,
    peerDependencies,
  })

  fs.writeFileSync(
    path.join(resolvedOut, '.gitignore'),
    ['/node_modules/', '/runtime/node_modules/', '*.log', '!/vendor/', '!/vendor/*.tgz', ''].join('\n'),
  )

  const template = fs.readFileSync(path.join(scriptDir, 'pi-package-release.README.md'), 'utf8')
  fs.writeFileSync(path.join(resolvedOut, 'README.md'), template.replaceAll('__PI_VERSION__', piPkg.version))

  return {
    outDir: resolvedOut,
    version: piPkg.version,
    playwrightCoreTarballName,
    dependencies,
    optionalDependencies,
    peerDependencies,
  }
}

function parseArgs(argv) {
  let out = path.join(defaultRepoRoot, 'dist-pi-package')
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--out') {
      const value = argv[index + 1]
      if (!value) {
        throw new Error('--out requires a directory path')
      }
      out = path.resolve(value)
      index += 1
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return { out }
}

export {
  assertSafeOutputDir,
  buildReleaseDependencies,
  buildReleasePeerDependencies,
  collectBarePackageImports,
  HOST_PROVIDED_EXTENSION_PACKAGES,
  stagePiPackage,
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  try {
    const { out } = parseArgs(process.argv.slice(2))
    const result = stagePiPackage({ outDir: out, repoRoot: defaultRepoRoot })
    console.log(`Built prebuilt Pi package at ${result.outDir} (version ${result.version})`)
    console.log(`Vendored playwright-core: vendor/${result.playwrightCoreTarballName}`)
    console.log(`dependencies (${Object.keys(result.dependencies).length}): ${JSON.stringify(result.dependencies, null, 2)}`)
    console.log(
      `optionalDependencies (${Object.keys(result.optionalDependencies).length}): ${JSON.stringify(result.optionalDependencies, null, 2)}`,
    )
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
