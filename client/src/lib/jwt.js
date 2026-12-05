const TOKEN_KEY = 'library-auth-token'

// Reads the payload only. The signature is verified by the API on every request
export function decodeToken(token) {
  try {
    const part = token.split('.')[1]
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
    const payload = JSON.parse(json)
    return payload && Number.isInteger(payload.sub) ? payload : null
  } catch {
    return null
  }
}

export function isExpired(payload, now = Date.now()) {
  return typeof payload.exp === 'number' && payload.exp * 1000 <= now
}

export function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function writeToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // The session then lasts until the tab closes
  }
}
