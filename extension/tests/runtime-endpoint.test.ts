import { describe, expect, test } from 'vitest'
import { isLoopbackExtensionHost, resolveExtensionEndpoint } from '../scripts/runtime-endpoint.mjs'

describe('isLoopbackExtensionHost', () => {
  test.each(['127.0.0.1', '127.0.0.2', 'localhost', 'LOCALHOST', '::1', '[::1]', '0:0:0:0:0:0:0:1'])(
    'accepts %j',
    (host) => {
      expect(isLoopbackExtensionHost(host)).toBe(true)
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
    '[::1',
    '::1]',
    'http://127.0.0.1',
  ])('rejects %j', (host) => {
    expect(isLoopbackExtensionHost(host)).toBe(false)
  })
})

describe('resolveExtensionEndpoint', () => {
  test('fork defaults to 127.0.0.1:19989 and ignores PLAYWRITER_PORT', () => {
    expect(resolveExtensionEndpoint({ env: { PLAYWRITER_PORT: '19988' }, mode: 'fork' })).toEqual({
      host: '127.0.0.1',
      urlHost: '127.0.0.1',
      port: 19989,
    })
  })

  test('fork ignores invalid PLAYWRITER_PORT and normalizes loopback hosts', () => {
    expect(
      resolveExtensionEndpoint({
        env: { PLAYWRITER_PORT: 'not-a-port', PI_BROWSER_HOST: '[::1]', PI_BROWSER_PORT: '20000' },
        mode: 'fork',
      }),
    ).toEqual({ host: '::1', urlHost: '[::1]', port: 20000 })
    expect(resolveExtensionEndpoint({ env: { PI_BROWSER_HOST: 'LOCALHOST' }, mode: 'fork' })).toEqual({
      host: 'localhost',
      urlHost: 'localhost',
      port: 19989,
    })
    expect(resolveExtensionEndpoint({ env: { PI_BROWSER_HOST: '::1' }, mode: 'fork' })).toEqual({
      host: '::1',
      urlHost: '[::1]',
      port: 19989,
    })
  })

  test('fork treats an empty PI_BROWSER_PORT as default', () => {
    expect(resolveExtensionEndpoint({ env: { PI_BROWSER_PORT: '' }, mode: 'fork' }).port).toBe(19989)
  })

  test.each(['0', '65536', '12.5', '-1', ' 19989', 'abc'])('fork rejects invalid PI_BROWSER_PORT=%j', (port) => {
    expect(() => resolveExtensionEndpoint({ env: { PI_BROWSER_PORT: port }, mode: 'fork' })).toThrow(/PI_BROWSER_PORT/)
  })

  test.each(['0.0.0.0', '192.168.1.1', 'http://127.0.0.1', '127.0.0.1:19989', '127.0.0.1.evil.com'])(
    'fork rejects non-loopback or URL PI_BROWSER_HOST=%j',
    (host) => {
      expect(() => resolveExtensionEndpoint({ env: { PI_BROWSER_HOST: host }, mode: 'fork' })).toThrow(/PI_BROWSER_HOST/)
    },
  )

  test('legacy uses PLAYWRITER_PORT and ignores PI_BROWSER_*', () => {
    expect(
      resolveExtensionEndpoint({
        env: { PLAYWRITER_PORT: '20001', PI_BROWSER_PORT: 'bad', PI_BROWSER_HOST: '0.0.0.0' },
        mode: 'legacy',
      }),
    ).toEqual({ host: '127.0.0.1', urlHost: '127.0.0.1', port: 20001 })
    expect(resolveExtensionEndpoint({ env: { PI_BROWSER_PORT: '20002' }, mode: 'legacy' })).toEqual({
      host: '127.0.0.1',
      urlHost: '127.0.0.1',
      port: 19988,
    })
  })

  test.each(['0', '65536', 'abc', '19988.5'])('legacy rejects invalid PLAYWRITER_PORT=%j', (port) => {
    expect(() => resolveExtensionEndpoint({ env: { PLAYWRITER_PORT: port }, mode: 'legacy' })).toThrow(/PLAYWRITER_PORT/)
  })
})
