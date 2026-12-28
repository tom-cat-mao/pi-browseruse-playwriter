function stripBrackets(value) {
  const trimmed = value.trim().toLowerCase()
  if (trimmed.startsWith('[') || trimmed.endsWith(']')) {
    return trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : null
  }
  return trimmed
}

export function isLoopbackExtensionHost(host) {
  if (typeof host !== 'string') {
    return false
  }
  const normalized = stripBrackets(host)
  if (normalized === null) {
    return false
  }
  if (normalized === 'localhost' || normalized === '::1' || normalized === '0:0:0:0:0:0:0:1') {
    return true
  }
  const parts = normalized.split('.')
  if (parts.length !== 4 || parts[0] !== '127') {
    return false
  }
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

function normalizeLoopbackHost(host) {
  const normalized = stripBrackets(host)
  if (normalized === '0:0:0:0:0:0:0:1') {
    return '::1'
  }
  if (normalized.includes('.')) {
    return normalized
      .split('.')
      .map((part) => String(Number(part)))
      .join('.')
  }
  return normalized
}

function parsePort({ value, variableName, defaultPort }) {
  if (value === undefined || value === '') {
    return defaultPort
  }
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
    throw new Error(`${variableName} must be an integer between 1 and 65535`)
  }
  return Number(value)
}

export function resolveExtensionEndpoint({ env, mode }) {
  if (mode === 'fork') {
    const rawHost = env.PI_BROWSER_HOST || '127.0.0.1'
    if (!isLoopbackExtensionHost(rawHost)) {
      throw new Error('PI_BROWSER_HOST must be a loopback host (127.0.0.0/8, localhost, or ::1)')
    }
    const host = normalizeLoopbackHost(rawHost)
    const port = parsePort({
      value: env.PI_BROWSER_PORT,
      variableName: 'PI_BROWSER_PORT',
      defaultPort: 19989,
    })
    return {
      host,
      urlHost: host.includes(':') ? `[${host}]` : host,
      port,
    }
  }
  if (mode === 'legacy') {
    const port = parsePort({
      value: env.PLAYWRITER_PORT,
      variableName: 'PLAYWRITER_PORT',
      defaultPort: 19988,
    })
    return { host: '127.0.0.1', urlHost: '127.0.0.1', port }
  }
  throw new Error(`Unknown extension endpoint mode: ${String(mode)}`)
}
