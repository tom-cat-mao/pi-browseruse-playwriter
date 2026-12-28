const EXTENSION_URL_PREFIX = 'chrome-extension://'
const RESTRICTED_URL_PREFIXES = [
  'chrome://',
  'devtools://',
  'edge://',
  'https://chrome.google.com/',
  'https://chromewebstore.google.com/',
]

export function isOwnExtensionUrl({
  url,
  ownExtensionId,
}: {
  url: string | undefined
  ownExtensionId: string
}): boolean {
  if (!url || !ownExtensionId || !url.startsWith(EXTENSION_URL_PREFIX)) return false
  const remainder = url.slice(EXTENSION_URL_PREFIX.length)
  return remainder === ownExtensionId || remainder.startsWith(`${ownExtensionId}/`)
}

export function isRestrictedExtensionTargetUrl({
  url,
  ownExtensionId,
}: {
  url: string | undefined
  ownExtensionId: string
}): boolean {
  if (!url) return false
  if (url.startsWith(EXTENSION_URL_PREFIX)) {
    return !isOwnExtensionUrl({ url, ownExtensionId })
  }
  return RESTRICTED_URL_PREFIXES.some((prefix) => {
    return url.startsWith(prefix)
  })
}
