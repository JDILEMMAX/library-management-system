export const API_URL = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '')

// Maps an axios failure to a kind the UI can render a tailored message for
export function describeError(error) {
  const status = error?.response?.status
  if (status === undefined) return { kind: 'network', status: null }
  if (status === 404 || status === 400) return { kind: 'not-found', status }
  if (status === 429) return { kind: 'rate-limited', status }
  return { kind: 'server', status }
}
