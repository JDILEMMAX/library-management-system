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

const AUTH_FIELDS = ['name', 'email', 'password']

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// Turns a failed auth request into a message plus per field errors for inline display.
// Nest validation errors arrive as an array of strings like "email must be an email"
export function parseAuthError(error) {
  const status = error?.response?.status
  if (status === undefined) {
    return {
      kind: 'network',
      message: `Cannot reach the library server at ${API_URL}. Check that the backend is running.`,
      fields: {},
    }
  }
  if (status === 429) {
    return {
      kind: 'rate-limited',
      message: 'Too many attempts. Wait a minute before trying again.',
      fields: {},
    }
  }

  const raw = error.response.data?.message
  const messages = (Array.isArray(raw) ? raw : [raw]).filter(
    (item) => typeof item === 'string',
  )
  const fields = {}
  const general = []

  for (const message of messages) {
    const field = AUTH_FIELDS.find((name) => message.toLowerCase().startsWith(name))
    if (field) fields[field] = fields[field] ?? capitalize(message)
    else general.push(message)
  }

  if (status === 409) {
    fields.email = fields.email ?? 'Email is already registered'
    return { kind: 'conflict', message: '', fields }
  }
  if (status === 401) {
    return { kind: 'unauthorized', message: 'Invalid email or password.', fields }
  }
  if (status === 400 && Object.keys(fields).length > 0) {
    return { kind: 'validation', message: '', fields }
  }
  return {
    kind: 'server',
    message: general[0] ?? 'Something went wrong on the server. Try again in a moment.',
    fields,
  }
}

export const authConfig = (token) => ({
  headers: { Authorization: `Bearer ${token}` },
})

// One readable sentence for any failed request. Nest sends validation problems as an array
export function apiMessage(error, fallback = 'Something went wrong. Try again in a moment.') {
  if (error?.response === undefined) {
    return `Cannot reach the library server at ${API_URL}. Check that the backend is running.`
  }
  const raw = error.response.data?.message
  const parts = (Array.isArray(raw) ? raw : [raw]).filter((item) => typeof item === 'string')
  if (error.response.status === 429) return 'Too many requests. Wait a moment and try again.'
  return parts.length > 0 ? parts.join('. ') : fallback
}
