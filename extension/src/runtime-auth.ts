export const RUNTIME_TOKEN_STORAGE_KEY = 'piBrowserToken'

export function buildRuntimeAuthHeaders(token: string | undefined): Record<string, string> {
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export function normalizeRuntimeToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}
