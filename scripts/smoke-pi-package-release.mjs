import childProcess from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import url from 'node:url'
import { createRequire } from 'node:module'
import { HOST_PROVIDED_EXTENSION_PACKAGES } from './build-pi-package-release.mjs'

const scriptDir = path.dirname(url.fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')

function commandExistsOnPath(command) {
  const pathValue = process.env.PATH || ''
  for (const dir of pathValue.split(path.delimiter)) {
    if (dir && fs.existsSync(path.join(dir, command))) {
      return true
    }
  }
  return false
}

function runInstall({ installer, pkgDir }) {
  const args =
    installer === 'bun'
      ? ['install', '--omit=dev', '--omit=peer']
      : ['install', '--omit=dev', '--legacy-peer-deps', '--no-audit', '--no-fund']
  console.log(`[${installer}] running ${installer} ${args.join(' ')}`)
  const result = childProcess.spawnSync(installer, args, {
    cwd: pkgDir,
    stdio: 'inherit',
    timeout: 240000,
  })
  if (result.error) {
    throw new Error(`[${installer}] install failed to run: ${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`[${installer}] install exited with status ${result.status}`)
  }
}

function assertPiManifestPaths({ pkgDir }) {
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const piField = pkg.pi || {}
  const entries = [...(piField.extensions || []), ...(piField.skills || [])]
  if (!Array.isArray(piField.extensions) || piField.extensions.length === 0) {
    throw new Error('package.json pi.extensions must be a non-empty array')
  }
  if (!Array.isArray(piField.skills) || piField.skills.length === 0) {
    throw new Error('package.json pi.skills must be a non-empty array')
  }
  for (const entry of entries) {
    if (!fs.existsSync(path.resolve(pkgDir, entry))) {
      throw new Error(`package.json pi entry does not exist after install: ${entry}`)
    }
  }
}

function resolvePiCodingAgentPackageJson({ hostRequire, baseJiti, parentUrl }) {
  try {
    return hostRequire.resolve('@earendil-works/pi-coding-agent/package.json')
  } catch {
    const resolved = baseJiti.esmResolve('@earendil-works/pi-coding-agent', parentUrl)
    const entryPath = resolved.startsWith('file:') ? url.fileURLToPath(resolved) : resolved
    let dir = path.dirname(entryPath)
    while (dir !== path.dirname(dir)) {
      const candidate = path.join(dir, 'package.json')
      if (
        fs.existsSync(candidate) &&
        JSON.parse(fs.readFileSync(candidate, 'utf8')).name === '@earendil-works/pi-coding-agent'
      ) {
        return candidate
      }
      dir = path.dirname(dir)
    }
    throw new Error(`Could not locate @earendil-works/pi-coding-agent/package.json from ${entryPath}`)
  }
}

function createHostJiti({ pkgDir }) {
  const piPackageJson = path.join(repoRoot, 'pi', 'package.json')
  const hostRequire = createRequire(piPackageJson)
  const { createJiti } = hostRequire('jiti')
  const baseJiti = createJiti(piPackageJson, { fsCache: false })
  const parentUrl = url.pathToFileURL(piPackageJson).href
  const alias = {}
  for (const name of [
    '@earendil-works/pi-ai',
    '@earendil-works/pi-coding-agent',
    '@earendil-works/pi-tui',
  ]) {
    alias[name] = url.fileURLToPath(baseJiti.esmResolve(name, parentUrl))
  }
  try {
    alias['@earendil-works/pi-agent-core'] = url.fileURLToPath(
      baseJiti.esmResolve('@earendil-works/pi-agent-core', parentUrl),
    )
  } catch {
    // Optional when the host does not resolve pi-agent-core from pi/package.json
  }
  const piCodingAgentRequire = createRequire(
    resolvePiCodingAgentPackageJson({ hostRequire, baseJiti, parentUrl }),
  )
  for (const specifier of ['typebox', 'typebox/compile', 'typebox/value']) {
    alias[specifier] = piCodingAgentRequire.resolve(specifier)
  }
  return createJiti(path.join(pkgDir, 'extensions', 'index.ts'), {
    alias,
    fsCache: false,
  })
}

async function checkPlaywrightCore({ pkgDir, installer }) {
  const entryPath = path.join(pkgDir, 'node_modules', '@xmorse', 'playwright-core', 'index.mjs')
  if (!fs.existsSync(entryPath)) {
    throw new Error(`[${installer}] missing installed @xmorse/playwright-core/index.mjs`)
  }
  const playwright = await import(`${url.pathToFileURL(entryPath).href}?installer=${installer}`)
  const chromium = playwright.chromium || playwright.default?.chromium
  if (!chromium || typeof chromium.launch !== 'function') {
    throw new Error(`[${installer}] installed @xmorse/playwright-core does not export a usable chromium`)
  }
  console.log(`[${installer}] @xmorse/playwright-core imported from installed package (chromium.launch OK)`)
}

function assertNoHostProvidedInstall({ pkgDir, installer }) {
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  for (const field of ['dependencies', 'optionalDependencies']) {
    const hostNames = Object.keys(pkg[field] || {}).filter((name) => {
      return HOST_PROVIDED_EXTENSION_PACKAGES.has(name)
    })
    if (hostNames.length > 0) {
      throw new Error(
        `[${installer}] package.json ${field} contains host-provided packages: ${hostNames.join(', ')}`,
      )
    }
  }
  if (pkg.peerDependencies?.typebox !== '*') {
    throw new Error(`[${installer}] package.json peerDependencies.typebox must be "*"`)
  }
  for (const relative of [
    path.join('node_modules', 'typebox'),
    path.join('node_modules', '@earendil-works', 'pi-coding-agent'),
  ]) {
    if (fs.existsSync(path.join(pkgDir, relative))) {
      throw new Error(`[${installer}] host-provided package must not be installed locally: ${relative}`)
    }
  }
  console.log(`[${installer}] manifest and node_modules contain no host-provided package installs`)
}

async function checkExtensionsAndBundledEntry({ pkgDir, installer }) {
  assertPiManifestPaths({ pkgDir })
  assertNoHostProvidedInstall({ pkgDir, installer })
  const jiti = createHostJiti({ pkgDir })
  const indexModule = await jiti.import(path.join(pkgDir, 'extensions', 'index.ts'))
  const factory = typeof indexModule === 'function' ? indexModule : indexModule.default
  if (typeof factory !== 'function') {
    throw new Error(`[${installer}] extensions/index.ts did not export a factory function`)
  }

  const tools = []
  const mockPi = {
    registerTool(tool) {
      tools.push(tool)
    },
    registerCommand() {},
    on() {},
  }
  factory(mockPi)

  const names = tools.map((tool) => {
    return tool.name
  })
  const browserFleet = names.filter((name) => {
    return name.startsWith('browser_')
  })
  if (
    names.length !== 15 ||
    new Set(names).size !== 15 ||
    !names.includes('browser') ||
    browserFleet.length !== 14 ||
    !tools.every((tool) => {
      return typeof tool.execute === 'function'
    })
  ) {
    throw new Error(
      `[${installer}] expected browser + 14 browser_* tools (15 total), got: ${names.join(', ')}`,
    )
  }

  const invalidSchemaTools = tools.filter((tool) => {
    const schema = tool.parameters
    if (!schema || typeof schema !== 'object') {
      return true
    }
    const kind = schema[Symbol.for('TypeBox.Kind')] ?? schema['~kind']
    return typeof kind !== 'string' && typeof kind !== 'symbol'
  })
  if (invalidSchemaTools.length > 0) {
    throw new Error(
      `[${installer}] tool parameters missing TypeBox Kind marker: ${invalidSchemaTools.map((tool) => tool.name).join(', ')}`,
    )
  }

  const bootstrapPath = path.join(pkgDir, 'extensions', 'bootstrap.ts')
  const bootstrapModule = await jiti.import(bootstrapPath)
  const resolveRuntimeEntry = bootstrapModule.resolveRuntimeEntry
  if (typeof resolveRuntimeEntry !== 'function') {
    throw new Error(`[${installer}] bootstrap.ts does not export resolveRuntimeEntry`)
  }
  const expectedRuntimeBin = path.join(pkgDir, 'runtime', 'bin-runtime.js')
  if (!fs.existsSync(expectedRuntimeBin)) {
    throw new Error(`[${installer}] bundled runtime launcher missing: ${expectedRuntimeBin}`)
  }
  const resolvedEntry = resolveRuntimeEntry({})
  if (
    resolvedEntry.command !== process.execPath ||
    !Array.isArray(resolvedEntry.args) ||
    path.resolve(resolvedEntry.args[0]) !== expectedRuntimeBin
  ) {
    throw new Error(
      `[${installer}] resolveRuntimeEntry({}) under jiti resolved to ${JSON.stringify(resolvedEntry)} instead of bundled ${expectedRuntimeBin} (check import.meta.url handling in jiti)`,
    )
  }
  console.log(
    `[${installer}] jiti factory registered browser + 14 browser_* tools; bundled runtime entry resolved correctly`,
  )
}

async function reserveFreePort() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = await new Promise((resolve, reject) => {
      const server = net.createServer()
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        const value = typeof address === 'object' && address !== null ? address.port : 0
        server.close((error) => {
          if (error) {
            reject(error)
          } else {
            resolve(value)
          }
        })
      })
    })
    if (port > 0 && port !== 19989) {
      return port
    }
  }
  throw new Error('Could not allocate a non-19989 loopback port')
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function waitForChildExit({ child, timeoutMs }) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve(true)
      return
    }
    const onExit = () => {
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(() => {
      child.off('exit', onExit)
      resolve(false)
    }, timeoutMs)
    child.once('exit', onExit)
  })
}

async function fetchJsonWithTimeout(targetUrl, timeoutMs = 1000) {
  const response = await fetch(targetUrl, { signal: AbortSignal.timeout(timeoutMs) })
  if (response.status !== 200) {
    throw new Error(`${targetUrl} returned HTTP ${response.status}`)
  }
  return response.json()
}

async function checkBundledRuntime({ pkgDir, smokeRoot, installer }) {
  const port = await reserveFreePort()
  const dataDir = path.join(smokeRoot, 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  const env = { ...process.env }
  delete env.PI_BROWSER_TOKEN
  env.PI_BROWSER_HOST = '127.0.0.1'
  env.PI_BROWSER_PORT = String(port)
  env.PI_BROWSER_DATA_DIR = dataDir
  env.PI_BROWSER_LOG_FILE_PATH = path.join(dataDir, 'relay-server.log')
  env.PI_BROWSER_CDP_LOG_FILE_PATH = path.join(dataDir, 'cdp.jsonl')
  env.PLAYWRITER_RECORDINGS_DIR = path.join(dataDir, 'recordings')
  env.PLAYWRITER_LOG_FILE_PATH = env.PI_BROWSER_LOG_FILE_PATH
  env.PLAYWRITER_CDP_LOG_FILE_PATH = env.PI_BROWSER_CDP_LOG_FILE_PATH

  const runtimePkg = JSON.parse(
    fs.readFileSync(path.join(pkgDir, 'runtime', 'package.json'), 'utf8'),
  )
  const child = childProcess.spawn(
    process.execPath,
    [path.join(pkgDir, 'runtime', 'bin-runtime.js')],
    {
      cwd: pkgDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let childOutput = ''
  child.stdout.on('data', (chunk) => {
    childOutput += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    childOutput += chunk.toString()
  })
  try {
    const baseUrl = `http://127.0.0.1:${port}`
    const deadline = Date.now() + 20000
    let capabilities = null
    let lastError = null
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(
          `[${installer}] bundled runtime exited early (code ${child.exitCode}):\n${childOutput}`,
        )
      }
      try {
        capabilities = await fetchJsonWithTimeout(`${baseUrl}/browser/v1/capabilities`)
        break
      } catch (error) {
        lastError = error
        await delay(250)
      }
    }
    if (!capabilities) {
      throw new Error(
        `[${installer}] runtime did not answer /browser/v1/capabilities within 20s: ${String(lastError)}\n${childOutput}`,
      )
    }
    if (capabilities.protocolVersion !== 1 || capabilities.managedGroups !== true) {
      throw new Error(
        `[${installer}] unexpected capabilities payload: ${JSON.stringify(capabilities)}`,
      )
    }

    const versionPayload = await fetchJsonWithTimeout(`${baseUrl}/version`)
    if (versionPayload.version !== runtimePkg.version) {
      throw new Error(
        `[${installer}] /version returned ${versionPayload.version}, expected ${runtimePkg.version}`,
      )
    }
    console.log(
      `[${installer}] bundled runtime listening on temporary 127.0.0.1:${port}, protocolVersion=1, version=${versionPayload.version}`,
    )

    child.kill('SIGTERM')
    const exitedGracefully = await waitForChildExit({ child, timeoutMs: 5000 })
    if (!exitedGracefully) {
      child.kill('SIGKILL')
      await waitForChildExit({ child, timeoutMs: 5000 })
      throw new Error(`[${installer}] runtime ignored SIGTERM for 5s and had to be SIGKILLed`)
    }
    console.log(`[${installer}] bundled runtime shut down cleanly via SIGTERM`)
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
      await waitForChildExit({ child, timeoutMs: 5000 })
    }
  }
}

async function runForInstaller({ installer, stagedDir }) {
  const tmpParent = path.join(repoRoot, 'tmp')
  fs.mkdirSync(tmpParent, { recursive: true })
  const smokeRoot = fs.mkdtempSync(path.join(tmpParent, 'pi-pkg-smoke-'))
  try {
    const workDir = path.join(smokeRoot, 'work')
    const pkgDir = path.join(workDir, 'pkg')
    fs.mkdirSync(workDir, { recursive: true })
    fs.cpSync(stagedDir, pkgDir, { recursive: true })

    runInstall({ installer, pkgDir })
    await checkPlaywrightCore({ pkgDir, installer })
    await checkExtensionsAndBundledEntry({ pkgDir, installer })
    await checkBundledRuntime({ pkgDir, smokeRoot, installer })
    console.log(`PASS [${installer}] pi-package release smoke check`)
  } finally {
    fs.rmSync(smokeRoot, { recursive: true, force: true })
    console.log(`[${installer}] cleaned temporary directory ${smokeRoot}`)
  }
}

function parseArgs(argv) {
  let stagedDir = path.join(repoRoot, 'dist-pi-package')
  let installer = null
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dir') {
      const value = argv[index + 1]
      if (!value) {
        throw new Error('--dir requires a staged directory')
      }
      stagedDir = path.resolve(value)
      index += 1
    } else if (arg === '--installer') {
      const value = argv[index + 1]
      if (value !== 'bun' && value !== 'npm') {
        throw new Error('--installer must be "bun" or "npm"')
      }
      installer = value
      index += 1
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return { stagedDir, installer }
}

async function main() {
  const { stagedDir, installer } = parseArgs(process.argv.slice(2))
  if (!fs.existsSync(path.join(stagedDir, 'package.json'))) {
    throw new Error(`Staged package not found at ${stagedDir}; run scripts/build-pi-package-release.mjs first`)
  }
  let installers
  if (installer) {
    installers = [installer]
  } else if (commandExistsOnPath('bun')) {
    installers = ['bun', 'npm']
  } else {
    installers = ['npm']
  }

  const failures = []
  for (const current of installers) {
    try {
      await runForInstaller({ installer: current, stagedDir })
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error)
      failures.push(`[${current}] ${message}`)
      console.error(`FAIL [${current}]:\n${message}`)
    }
  }

  if (failures.length > 0) {
    process.exitCode = 1
  } else {
    console.log(`All Pi package smoke checks passed: ${installers.join(', ')}`)
  }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : String(error))
    process.exitCode = 1
  })
}

export { runForInstaller }
