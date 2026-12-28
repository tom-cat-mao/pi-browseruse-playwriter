function stripRuntimeHostBrackets(host: string): string | undefined {
  const normalized = host.trim().toLowerCase()
  if (normalized.startsWith('[') || normalized.endsWith(']')) {
    if (!normalized.startsWith('[') || !normalized.endsWith(']')) return undefined
    return normalized.slice(1, -1)
  }
  return normalized
}

export function normalizeLoopbackRuntimeHost(host: string): string | undefined {
  const normalized = stripRuntimeHostBrackets(host)
  if (normalized === undefined || normalized.includes('://') || normalized.includes('/')) {
    return undefined
  }
  if (normalized === 'localhost' || normalized === '::1') return normalized
  if (normalized === '0:0:0:0:0:0:0:1') return '::1'

  const parts = normalized.split('.')
  if (parts.length !== 4 || parts[0] !== '127') return undefined
  const isIpv4 = parts.every((part) => {
    return /^\d{1,3}$/.test(part) && Number(part) <= 255
  })
  if (!isIpv4) return undefined
  return parts.map((part) => String(Number(part))).join('.')
}

export function isLoopbackRuntimeHost(host: string): boolean {
  return normalizeLoopbackRuntimeHost(host) !== undefined
}

export function formatRuntimeHostForUrl(host: string): string {
  const loopbackHost = normalizeLoopbackRuntimeHost(host)
  if (loopbackHost) {
    return loopbackHost.includes(':') ? `[${loopbackHost}]` : loopbackHost
  }
  let fallback = host.trim()
  if (fallback.startsWith('[') && fallback.endsWith(']')) {
    fallback = fallback.slice(1, -1)
  }
  return fallback.includes(':') ? `[${fallback}]` : fallback
}
