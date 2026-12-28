import { describe, expect, test } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'

const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..')
const workflowPath = path.join(repoRoot, '.github/workflows/pi-package-release.yml')
const text = fs.readFileSync(workflowPath, 'utf8')

describe('pi-package-release workflow', () => {
  test('declares manual and pi-release tag triggers with write permission and serialized concurrency', () => {
    expect(text).toContain('name: Publish Pi package')
    expect(text).toContain('workflow_dispatch')
    expect(text).toContain('pi-release-*')
    expect(text).toMatch(/^permissions:\s*\n\s+contents: write/m)
    expect(text).toContain('concurrency:')
    expect(text).toContain('cancel-in-progress: false')
  })

  test('never publishes to npm, uses npm tokens, or force-pushes', () => {
    expect(text).not.toContain('npm publish')
    expect(text).not.toContain('NPM_TOKEN')
    expect(text).not.toContain('--force')
    expect(text).not.toContain('git push -f')
    expect(text).not.toMatch(/git push[^\n]*\s\+[^ \n]+/)
  })

  test('scopes push trigger only to pi-release tags without branch triggers', () => {
    const pushStart = text.indexOf('\n  push:\n')
    const permissionsStart = text.indexOf('\npermissions:\n', pushStart)
    expect(pushStart).toBeGreaterThan(-1)
    expect(permissionsStart).toBeGreaterThan(pushStart)
    const pushBlock = text.slice(pushStart, permissionsStart)
    expect(pushBlock).toContain('pi-release-*')
    expect(pushBlock).not.toContain('branches:')
  })

  test('does not auto-trigger on pi-package branch pushes', () => {
    const onStart = text.indexOf('\non:\n')
    const concurrencyStart = text.indexOf('\nconcurrency:\n')
    expect(onStart).toBeGreaterThanOrEqual(0)
    expect(concurrencyStart).toBeGreaterThan(onStart)
    const triggerBlock = text.slice(onStart, concurrencyStart)
    const branchLines = triggerBlock.split('\n').filter((line) => /^\s+branches:/.test(line))
    expect(branchLines).toEqual([])
    expect(triggerBlock).not.toMatch(/branches:[\s\S]*pi-package/)
  })

  test('stages and smoke-tests the package before pushing pi-package', () => {
    const stagePos = text.indexOf('build-pi-package-release.mjs')
    const smokePos = text.indexOf('smoke-pi-package-release.mjs')
    const pushPos = text.indexOf('HEAD:refs/heads/pi-package')

    expect(stagePos).toBeGreaterThan(-1)
    expect(smokePos).toBeGreaterThan(-1)
    expect(pushPos).toBeGreaterThan(-1)
    expect(stagePos).toBeLessThan(smokePos)
    expect(smokePos).toBeLessThan(pushPos)
  })

  test('uses smoke command, safe tracked cleanup, installation commands, and summary output', () => {
    expect(text).toContain('smoke-pi-package-release.mjs --dir dist-pi-package')
    expect(text).toContain('pi update --extensions')
    expect(text).toContain('pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-package')
    expect(text).toContain('git rm -rf --ignore-unmatch .')
    expect(text).toMatch(/git rm -rf --ignore-unmatch \./)
    expect(text).not.toContain('git rm -rf .')
    expect(text).not.toContain('git clean -fdx')
    expect(text).toContain('GITHUB_STEP_SUMMARY')
  })

  test('validates tag ref before branch push and checks remote tags without swallowing ls-remote failures', () => {
    const checkRefPos = text.indexOf('git check-ref-format')
    const pushBranchPos = text.indexOf('git push origin HEAD:refs/heads/pi-package')
    expect(checkRefPos).toBeGreaterThan(-1)
    expect(pushBranchPos).toBeGreaterThan(-1)
    expect(checkRefPos).toBeLessThan(pushBranchPos)
    expect(text).toContain('existing_tag="$(git ls-remote')
    expect(text).not.toContain('[ -n "$(git ls-remote')
  })
})
