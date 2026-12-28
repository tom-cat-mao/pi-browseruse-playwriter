import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'
import childProcess from 'node:child_process'
import { build } from 'vite'
import { assertFirefoxCsp } from '../../scripts/firefox-csp.mjs'
import { resolveExtensionEndpoint } from './runtime-endpoint.mjs'

const extensionDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..')
const outDirName = process.env.PI_BROWSER_FIREFOX_DIST || 'dist-firefox'
if (!/^dist-firefox(?:-[a-z0-9-]+)?$/.test(outDirName)) {
  throw new Error('PI_BROWSER_FIREFOX_DIST must be dist-firefox or a dist-firefox-<suffix> directory')
}
const outDir = path.join(extensionDir, outDirName)
const endpoint = resolveExtensionEndpoint({ env: process.env, mode: 'fork' })

const runtimePackage = JSON.parse(fs.readFileSync(path.join(extensionDir, '../playwriter/package.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, 'manifest.firefox.json'), 'utf8'))
const chromeManifest = JSON.parse(fs.readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8'))
assertFirefoxCsp(manifest)
if (manifest.version !== chromeManifest.version) {
  throw new Error('Firefox and Chrome extension manifest versions must match')
}

const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const typecheck = childProcess.spawnSync(pnpmCommand, ['exec', 'tsc', '--project', '.'], {
  cwd: extensionDir,
  stdio: 'inherit',
})
if (typecheck.status !== 0) {
  process.exit(typecheck.status ?? 1)
}

fs.rmSync(outDir, { recursive: true, force: true })
for (const entry of ['firefox-background', 'firefox-dom', 'firefox-popup', 'firefox-tutorial']) {
  await build({
    configFile: false,
    root: extensionDir,
    define: {
      'process.env.PI_BROWSER_HOST': JSON.stringify(endpoint.urlHost),
      'process.env.PI_BROWSER_PORT': JSON.stringify(String(endpoint.port)),
      __PLAYWRITER_VERSION__: JSON.stringify(runtimePackage.version),
    },
    build: {
      outDir,
      emptyOutDir: false,
      minify: false,
      sourcemap: false,
      target: 'firefox139',
      lib: {
        entry: path.join(extensionDir, 'src', `${entry}.ts`),
        name: entry.replace(/-([a-z])/g, (_match, letter) => {
          return letter.toUpperCase()
        }),
        formats: ['iife'],
        fileName: () => {
          return `${entry}.js`
        },
      },
    },
  })
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
fs.writeFileSync(
  path.join(outDir, 'firefox-build.json'),
  `${JSON.stringify({ host: endpoint.host, port: endpoint.port }, null, 2)}\n`,
)
fs.copyFileSync(path.join(extensionDir, 'src/firefox-popup.html'), path.join(outDir, 'firefox-popup.html'))
fs.copyFileSync(path.join(extensionDir, 'src/firefox-tutorial.html'), path.join(outDir, 'firefox-tutorial.html'))
fs.copyFileSync(path.join(extensionDir, 'src/firefox-tutorial.css'), path.join(outDir, 'firefox-tutorial.css'))
fs.cpSync(path.join(extensionDir, 'icons'), path.join(outDir, 'icons'), { recursive: true })
console.log(`Built Firefox extension at ${outDir}`)
console.log('Development loading: about:debugging#/runtime/this-firefox → Load Temporary Add-on → manifest.json')
console.log('This unsigned build is not an AMO release. Ordinary permanent Firefox installation requires signing.')
