import { describe, expect, test } from 'vitest'
import { isOwnExtensionUrl, isRestrictedExtensionTargetUrl } from '../src/extension-url'
import { buildRuntimeAuthHeaders, normalizeRuntimeToken } from '../src/runtime-auth'
import { formatRuntimeHostForUrl, isLoopbackRuntimeHost } from '../src/runtime-endpoint'

const FORK_EXTENSION_ID = 'eeklahpecooapnailfaebkjjembkjhhg'
const UPSTREAM_STORE_ID = 'jfeammnjpkecdekppnclgkkffahnhfhe'
const UPSTREAM_DEV_ID = 'pebbngnfojnignonigcnkdilknapkgid'

describe('isLoopbackRuntimeHost', () => {
  test.each(['127.0.0.1', '127.0.0.2', 'localhost', 'LOCALHOST', '::1', '[::1]', '0:0:0:0:0:0:0:1'])(
    'accepts %j',
    (host) => {
      expect(isLoopbackRuntimeHost(host)).toBe(true)
    },
  )

  test.each([
    '0.0.0.0',
    '127.evil.com',
    '127.0.0.1.evil.com',
    '127.0.0.256',
    '192.168.1.1',
    '',
    'example.com',
    'http://127.0.0.1:19989',
    '[::1',
    '::1]',
  ])('rejects %j', (host) => {
    expect(isLoopbackRuntimeHost(host)).toBe(false)
  })
})

describe('formatRuntimeHostForUrl', () => {
  test('formats IPv6 hosts with brackets and is idempotent', () => {
    expect(formatRuntimeHostForUrl('::1')).toBe('[::1]')
    expect(formatRuntimeHostForUrl('[::1]')).toBe('[::1]')
    expect(formatRuntimeHostForUrl(formatRuntimeHostForUrl('::1'))).toBe('[::1]')
  })

  test('leaves IPv4 and localhost hosts unchanged', () => {
    expect(formatRuntimeHostForUrl('127.0.0.1')).toBe('127.0.0.1')
    expect(formatRuntimeHostForUrl('localhost')).toBe('localhost')
  })
})

describe('extension target URLs', () => {
  test('treats only ownExtensionId URLs as own and unrestricted', () => {
    const forkUrl = `chrome-extension://${FORK_EXTENSION_ID}/tutorial.html`
    const storeUrl = `chrome-extension://${UPSTREAM_STORE_ID}/tutorial.html`
    const devUrl = `chrome-extension://${UPSTREAM_DEV_ID}/tutorial.html`

    expect(isOwnExtensionUrl({ url: forkUrl, ownExtensionId: FORK_EXTENSION_ID })).toBe(true)
    expect(isRestrictedExtensionTargetUrl({ url: forkUrl, ownExtensionId: FORK_EXTENSION_ID })).toBe(false)
    expect(isRestrictedExtensionTargetUrl({ url: storeUrl, ownExtensionId: FORK_EXTENSION_ID })).toBe(true)
    expect(isRestrictedExtensionTargetUrl({ url: devUrl, ownExtensionId: FORK_EXTENSION_ID })).toBe(true)

    expect(isOwnExtensionUrl({ url: devUrl, ownExtensionId: UPSTREAM_DEV_ID })).toBe(true)
    expect(isRestrictedExtensionTargetUrl({ url: devUrl, ownExtensionId: UPSTREAM_DEV_ID })).toBe(false)
    expect(isRestrictedExtensionTargetUrl({ url: forkUrl, ownExtensionId: UPSTREAM_DEV_ID })).toBe(true)
    expect(isRestrictedExtensionTargetUrl({ url: storeUrl, ownExtensionId: UPSTREAM_DEV_ID })).toBe(true)

    expect(isOwnExtensionUrl({ url: forkUrl, ownExtensionId: '' })).toBe(false)
    expect(isOwnExtensionUrl({ url: undefined, ownExtensionId: FORK_EXTENSION_ID })).toBe(false)
  })

  test('keeps browser-internal and store URLs restricted and ordinary URLs unrestricted', () => {
    for (const url of [
      'chrome://extensions',
      'devtools://devtools/bundled/inspector.html',
      'edge://settings',
      'https://chrome.google.com/webstore',
      'https://chromewebstore.google.com/detail/example',
    ]) {
      expect(isRestrictedExtensionTargetUrl({ url, ownExtensionId: FORK_EXTENSION_ID })).toBe(true)
    }
    for (const url of ['about:blank', undefined, 'https://example.com', 'http://localhost:3000']) {
      expect(isRestrictedExtensionTargetUrl({ url, ownExtensionId: FORK_EXTENSION_ID })).toBe(false)
    }
  })
})

describe('runtime auth helpers', () => {
  test('builds Bearer header only for non-empty tokens', () => {
    expect(buildRuntimeAuthHeaders('secret')).toEqual({ Authorization: 'Bearer secret' })
    expect(buildRuntimeAuthHeaders(undefined)).toEqual({})
    expect(buildRuntimeAuthHeaders('')).toEqual({})
  })

  test('normalizes storage values to non-empty trimmed strings', () => {
    expect(normalizeRuntimeToken('  secret  ')).toBe('secret')
    expect(normalizeRuntimeToken('secret')).toBe('secret')
    expect(normalizeRuntimeToken('')).toBeUndefined()
    expect(normalizeRuntimeToken('   ')).toBeUndefined()
    expect(normalizeRuntimeToken(undefined)).toBeUndefined()
    expect(normalizeRuntimeToken(null)).toBeUndefined()
    expect(normalizeRuntimeToken(123)).toBeUndefined()
  })
})
