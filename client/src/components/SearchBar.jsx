import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'

const DEBOUNCE_MS = 400

export default function SearchBar({ onSearch, initialValue = '' }) {
  const [query, setQuery] = useState(initialValue)
  const lastEmitted = useRef(initialValue.trim())

  useEffect(() => {
    const value = query.trim()
    // Nothing new to report, so no timer is needed
    if (value === lastEmitted.current) return

    const timer = setTimeout(() => {
      lastEmitted.current = value
      onSearch(value)
    }, DEBOUNCE_MS)

    // Every keystroke cancels the previous timer so only a pause in typing fires
    return () => clearTimeout(timer)
  }, [query, onSearch])

  const clear = () => {
    setQuery('')
    lastEmitted.current = ''
    onSearch('')
  }

  return (
    <div className="glass group relative flex items-center rounded-2xl transition-all duration-300 focus-within:border-cyan-500/60 focus-within:shadow-glow-cyan">
      <Search
        className="pointer-events-none absolute left-4 size-5 text-slate-500 transition-colors group-focus-within:text-cyan-300"
        aria-hidden="true"
      />
      <input
        type="search"
        role="searchbox"
        aria-label="Search books by title or author"
        placeholder="Search by title or author..."
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="h-14 w-full rounded-2xl bg-transparent pl-12 pr-12 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="press absolute right-3 grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
