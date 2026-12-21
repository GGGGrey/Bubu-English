// Playwright also emits request events for local decoded image blobs.
export function gameResource(url, base) {
  const root = new URL('./', base)
  const requested = new URL(url)
  if (requested.protocol === 'blob:') return requested.origin === root.origin
  return requested.href.startsWith(root.href)
}
