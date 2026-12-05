// Reading lists live in localStorage, one slot per owner: the guest or a signed in user
const PREFIX = 'reading-list:'

export const GUEST_OWNER = 'guest'

export const ownerFor = (userId) =>
  Number.isInteger(userId) ? `user:${userId}` : GUEST_OWNER

export const storageKeyFor = (owner) => PREFIX + owner

// Keeps only what the list pages render, so storage stays small and stock is never stale
export function toSnapshot(book) {
  if (!book || !Number.isInteger(book.id)) return null
  return {
    id: book.id,
    title: String(book.title ?? ''),
    author: String(book.author ?? ''),
    isbn: String(book.isbn ?? ''),
    coverImage: typeof book.coverImage === 'string' ? book.coverImage : null,
    genreId: Number.isInteger(book.genreId) ? book.genreId : null,
    genre: book.genre ? { id: book.genre.id, name: String(book.genre.name) } : null,
    savedAt: typeof book.savedAt === 'string' ? book.savedAt : new Date().toISOString(),
  }
}

// Drops malformed entries and duplicates so a hand-edited or old payload cannot break the UI
export function sanitizeList(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const list = []
  for (const entry of value) {
    const snapshot = toSnapshot(entry)
    if (!snapshot || seen.has(snapshot.id)) continue
    seen.add(snapshot.id)
    list.push(snapshot)
  }
  return list
}

export function loadList(owner) {
  try {
    return sanitizeList(JSON.parse(localStorage.getItem(storageKeyFor(owner)) ?? '[]'))
  } catch {
    return []
  }
}

export function saveList(owner, list) {
  try {
    localStorage.setItem(storageKeyFor(owner), JSON.stringify(list))
  } catch {
    // Storage can be full or blocked, so persistence is best effort
  }
}

// Folds the guest list into the user's list on login. The user's saved order wins and
// the guest slot is emptied so the same books are never merged twice
export function mergeGuestList(userId) {
  const owner = ownerFor(userId)
  const guest = loadList(GUEST_OWNER)
  const existing = loadList(owner)
  const known = new Set(existing.map((book) => book.id))
  const additions = guest.filter((book) => !known.has(book.id))
  const merged = [...existing, ...additions]

  saveList(owner, merged)
  try {
    localStorage.removeItem(storageKeyFor(GUEST_OWNER))
  } catch {
    // Nothing to clean up when storage is blocked
  }
  return { added: additions.length, total: merged.length }
}
