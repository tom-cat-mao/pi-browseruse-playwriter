export function isLoopbackRuntimeHost(host: string): boolean {
  let normalized = host.trim().toLowerCase()
  if (normalized.includes('://') || normalized.includes('/')) return false
  if (normalized.startsWith('[') || normalized.endsWith(']')) {
    if (!normalized.startsWith('[') || !normalized.endsWith(']')) return false
    normalized = normalized.slice(1, -1)
  }
  if (normalized === 'localhost' || normalized === '::1' || normalized === '0:0:0:0:0:0:0:1') {
    return true
  }
  const parts = normalized.split('.')
  if (parts.length !== 4 || parts[0] !== '127') return false
  return parts.every((part) => {
    return /^\d{1,3}$/.test(part) && Number(part) <= 255
  })
}

export function formatRuntimeHostForUrl(host: string): string {
  let normalized = host.trim()
  if (normalized.startsWith('[') && normalized.endsWith(']')) {
    normalized = normalized.slice(1, -1)
  }
  return normalized.includes(':') ? `[${normalized}]` : normalized
}
