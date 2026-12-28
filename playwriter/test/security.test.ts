import { describe, it, expect, afterEach } from 'vitest'
import { startPlayWriterCDPRelayServer, type RelayServer } from '../src/cdp-relay.js'
import type { CdpLogger } from '../src/cdp-log.js'
import { WebSocket } from 'ws'
import { createMCPClient } from '../src/mcp-client.js'

const nullCdpLogger: CdpLogger = {
  log() {},
  async flush() {},
  logFilePath: '',
}

describe('Security Tests', () => {
  let server: RelayServer | null = null
  let port = 0

  async function startRelay(options: { token?: string } = {}): Promise<void> {
    server = await startPlayWriterCDPRelayServer({
      port: 0,
      ...(options.token ? { token: options.token } : {}),
      cdpLogger: nullCdpLogger,
      cloudSessionsFilePath: false,
    })
    port = server.port
  }

  afterEach(async () => {
    if (server) {
      await server.close()
      server = null
    }
    port = 0
  })

  it('should enforce token authentication for /cdp endpoint', async () => {
    const token = 'secret-token'
    await startRelay({ token })

    const tryConnect = (tokenParam?: string) => {
      return new Promise<void>((resolve, reject) => {
        const url = `ws://127.0.0.1:${port}/cdp${tokenParam ? `?token=${tokenParam}` : ''}`
        const ws = new WebSocket(url)

        ws.on('open', () => {
          ws.close()
          resolve()
        })

        ws.on('error', (err) => {
          reject(err)
        })

        ws.on('unexpected-response', (req, res) => {
          reject(new Error(`Unexpected response: ${res.statusCode}`))
          ws.close()
        })
      })
    }

    await expect(tryConnect()).rejects.toThrow(/Unexpected response: (400|401|403)/)
    await expect(tryConnect('wrong-token')).rejects.toThrow(/Unexpected response: (400|401|403)/)
    await expect(tryConnect(token)).resolves.not.toThrow()
  })

  it('starts the MCP against a token-protected remote relay', async () => {
    const token = 'secret-token'
    await startRelay({ token })

    const mcp = await createMCPClient({
      args: ['--host', `http://127.0.0.1:${port}`, '--token', token],
    })

    await mcp.cleanup()
  })

  it('should enforce localhost restrictions for /extension endpoint', async () => {
    await startRelay()

    const tryConnectExtension = (origin?: string) => {
      return new Promise<void>((resolve, reject) => {
        const url = `ws://127.0.0.1:${port}/extension`
        const options = origin ? { headers: { Origin: origin } } : {}
        const ws = new WebSocket(url, options)

        ws.on('open', () => {
          ws.close()
          resolve()
        })

        ws.on('error', (err) => {
          reject(err)
        })

        ws.on('unexpected-response', (req, res) => {
          reject(new Error(`Unexpected response: ${res.statusCode}`))
          ws.close()
        })
      })
    }

    await expect(tryConnectExtension('chrome-extension://jfeammnjpkecdekppnclgkkffahnhfhe')).resolves.not.toThrow()
    await expect(tryConnectExtension('http://evil.com')).rejects.toThrow(/Unexpected response: (400|401|403)/)
    await expect(tryConnectExtension()).rejects.toThrow(/Unexpected response: (400|401|403)/)
  })

  // =========================================================================
  // Privileged HTTP route hardening (/cli/*, /recording/*)
  //
  // These tests verify that cross-origin browser requests are blocked even
  // without CORS preflight (the "simple request" attack vector where POST +
  // Content-Type: text/plain bypasses CORS entirely).
  // =========================================================================

  const httpRequest = ({
    path,
    method = 'POST',
    headers = {},
  }: {
    path: string
    method?: string
    headers?: Record<string, string>
  }) => {
    return fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify({ sessionId: '1', code: 'true' }) : undefined,
    })
  }

  it('should block cross-origin browser requests to /cli/* via Sec-Fetch-Site', async () => {
    await startRelay()

    const crossSite = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(crossSite.status).toBe(403)

    const sameSite = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-site' },
    })
    expect(sameSite.status).toBe(403)
  })

  it('should block cross-origin browser requests to /recording/* via Sec-Fetch-Site', async () => {
    await startRelay()

    const res = await httpRequest({
      path: '/recording/status',
      method: 'GET',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(res.status).toBe(403)
  })

  it('should block POST with non-JSON Content-Type (text/plain bypass)', async () => {
    await startRelay()

    const textPlain = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'text/plain' },
    })
    expect(textPlain.status).toBe(415)

    const formData = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    expect(formData.status).toBe(415)

    const noContentType = await httpRequest({
      path: '/cli/execute',
      headers: {},
    })
    expect(noContentType.status).toBe(415)
  })

  it('should allow requests without Sec-Fetch-Site (Node.js/CLI clients)', async () => {
    await startRelay()

    const res = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'application/json' },
    })
    expect(res.status).toBe(404)
  })

  it('should allow same-origin browser requests', async () => {
    await startRelay()

    const res = await httpRequest({
      path: '/cli/execute',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin' },
    })
    expect(res.status).toBe(404)
  })

  it('should enforce token on /cli/* and /recording/* when token mode is enabled', async () => {
    const secretToken = 'test-secret-token'
    await startRelay({ token: secretToken })

    const noToken = await httpRequest({
      path: '/cli/sessions',
      method: 'GET',
      headers: {},
    })
    expect(noToken.status).toBe(401)

    const wrongToken = await httpRequest({
      path: '/cli/sessions',
      method: 'GET',
      headers: { Authorization: 'Bearer wrong-token' },
    })
    expect(wrongToken.status).toBe(401)

    const bearerOk = await httpRequest({
      path: '/cli/sessions',
      method: 'GET',
      headers: { Authorization: `Bearer ${secretToken}` },
    })
    expect(bearerOk.status).toBe(200)

    const queryOk = await fetch(`http://127.0.0.1:${port}/cli/sessions?token=${secretToken}`)
    expect(queryOk.status).toBe(200)

    const recordingNoToken = await httpRequest({
      path: '/recording/status',
      method: 'GET',
      headers: {},
    })
    expect(recordingNoToken.status).toBe(401)

    const recordingWithToken = await httpRequest({
      path: '/recording/status',
      method: 'GET',
      headers: { Authorization: `Bearer ${secretToken}` },
    })
    expect(recordingWithToken.status).toBe(200)

    const mcpLogWithoutToken = await fetch(`http://127.0.0.1:${port}/mcp-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'log', args: ['test'] }),
    })
    expect(mcpLogWithoutToken.status).toBe(401)

    const mcpLogWithToken = await fetch(`http://127.0.0.1:${port}/mcp-log`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ level: 'log', args: ['test'] }),
    })
    expect(mcpLogWithToken.status).toBe(200)
  })

  it('should enforce token on browser metadata routes when token mode is enabled', async () => {
    const secretToken = 'test-secret-token'
    await startRelay({ token: secretToken })
    const paths = ['/extension/status', '/extensions/status', '/json/list']

    const unauthorizedStatuses = await Promise.all(
      paths.map(async (path) => {
        const response = await fetch(`http://127.0.0.1:${port}${path}`)
        return response.status
      }),
    )
    expect(unauthorizedStatuses).toEqual(paths.map(() => 401))

    const authorizedStatuses = await Promise.all(
      paths.map(async (path) => {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, {
          headers: { Authorization: `Bearer ${secretToken}` },
        })
        return response.status
      }),
    )
    expect(authorizedStatuses).toEqual(paths.map(() => 200))
  })

  it('should allow the extension worker to call /recorder/start and /recorder/stop', async () => {
    await startRelay()

    // Service worker fetch is Sec-Fetch-Site: cross-site (chrome-extension → localhost).
    // These two routes skip that block so the toolbar Record button works.
    const recorderStart = await httpRequest({
      path: '/recorder/start',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(recorderStart.status).not.toBe(403)

    const recorderStop = await httpRequest({
      path: '/recorder/stop',
      headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(recorderStop.status).not.toBe(403)

    const recorderStatus = await httpRequest({
      path: '/recorder/status',
      method: 'GET',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(recorderStatus.status).toBe(403)
  })

  it('should not allow a website origin to pass CORS preflight on /recorder/start', async () => {
    await startRelay()

    const preflight = ({ origin }: { origin: string }) => {
      return fetch(`http://127.0.0.1:${port}/recorder/start`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
        },
      })
    }

    const website = await preflight({ origin: 'https://evil.com' })
    expect(website.headers.get('access-control-allow-origin')).toBeNull()

    const extension = await preflight({
      origin: 'chrome-extension://jfeammnjpkecdekppnclgkkffahnhfhe',
    })
    expect(extension.headers.get('access-control-allow-origin')).toBe(
      'chrome-extension://jfeammnjpkecdekppnclgkkffahnhfhe',
    )
  })

  it('should still enforce Content-Type on /recorder/* cross-origin requests', async () => {
    await startRelay()

    const textPlain = await httpRequest({
      path: '/recorder/start',
      headers: { 'Content-Type': 'text/plain', 'Sec-Fetch-Site': 'cross-site' },
    })
    expect(textPlain.status).toBe(415)
  })

  it('should not require token on local routes when no token is configured', async () => {
    await startRelay()

    const paths = ['/cli/sessions', '/extension/status', '/extensions/status', '/json/list']
    const statuses = await Promise.all(
      paths.map(async (path) => {
        const response = await fetch(`http://127.0.0.1:${port}${path}`)
        return response.status
      }),
    )
    expect(statuses).toEqual(paths.map(() => 200))

    const mcpLog = await fetch(`http://127.0.0.1:${port}/mcp-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: 'log', args: ['test'] }),
    })
    expect(mcpLog.status).toBe(200)
  })
})
