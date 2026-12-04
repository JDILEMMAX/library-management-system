// Full class names are listed so Tailwind can detect them at build time
const COVER_THEMES = [
  {
    gradient: 'from-cyan-500/40 via-sky-900/60 to-slate-950',
    glow: 'bg-cyan-400/25',
    ink: 'text-cyan-100',
  },
  {
    gradient: 'from-emerald-500/40 via-teal-900/60 to-slate-950',
    glow: 'bg-emerald-400/25',
    ink: 'text-emerald-100',
  },
  {
    gradient: 'from-violet-500/40 via-indigo-900/60 to-slate-950',
    glow: 'bg-violet-400/25',
    ink: 'text-violet-100',
  },
  {
    gradient: 'from-amber-500/35 via-orange-900/55 to-slate-950',
    glow: 'bg-amber-400/20',
    ink: 'text-amber-100',
  },
  {
    gradient: 'from-rose-500/35 via-fuchsia-900/55 to-slate-950',
    glow: 'bg-rose-400/20',
    ink: 'text-rose-100',
  },
]

// Books of one genre share a palette so the catalog reads as colour-coded shelves
export function getCoverTheme(book) {
  const seed = Number.isInteger(book.genreId) ? book.genreId : book.id
  return COVER_THEMES[Math.abs(seed) % COVER_THEMES.length]
}

const FILLER_WORDS = new Set(['the', 'a', 'an', 'of', 'and', 'to', 'in', 'for'])

// Monogram for the generated cover: first letters of the two leading meaningful words
export function getInitials(title) {
  const words = title.split(/[\s:-]+/).filter(Boolean)
  const meaningful = words.filter((word) => !FILLER_WORDS.has(word.toLowerCase()))
  const pool = meaningful.length > 0 ? meaningful : words
  if (pool.length === 1) return pool[0].slice(0, 2).toUpperCase()
  return pool
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

// tone: ok (plenty) | low (last copies) | out (none on the shelf)
export function getAvailability(book) {
  const { availableCopies, totalCopies } = book
  if (availableCopies <= 0) {
    return { tone: 'out', label: 'Checked out', detail: `0 of ${totalCopies} on shelf` }
  }
  if (availableCopies === 1) {
    return { tone: 'low', label: 'Last copy', detail: `1 of ${totalCopies} on shelf` }
  }
  return {
    tone: 'ok',
    label: `${availableCopies} available`,
    detail: `${availableCopies} of ${totalCopies} on shelf`,
  }
}

export function sortBooks(books, sortBy, sortOrder) {
  const direction = sortOrder === 'desc' ? -1 : 1
  const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
  return [...books].sort(
    (a, b) =>
      collator.compare(a[sortBy], b[sortBy]) * direction ||
      collator.compare(a.title, b.title) ||
      a.id - b.id,
  )
}

export function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date)
}
