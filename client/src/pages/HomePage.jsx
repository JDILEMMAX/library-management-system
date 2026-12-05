import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import axios from 'axios'
import BookGrid from '../components/BookGrid'
import GenreFilter from '../components/GenreFilter'
import SearchBar from '../components/SearchBar'
import SortControls from '../components/SortControls'
import { API_URL } from '../lib/api'
import { DEFAULT_FILTERS, PAGE_SIZE, loadFilters, saveFilters } from '../lib/filters'

export default function HomePage() {
  const location = useLocation()

  // Filter state lives here so SearchBar, the genre pills and BookGrid stay in sync
  const [initial] = useState(() =>
    location.state?.genreId
      ? { ...DEFAULT_FILTERS, genreId: location.state.genreId }
      : loadFilters(),
  )
  const [search, setSearch] = useState(initial.search)
  const [genreId, setGenreId] = useState(initial.genreId)
  const [sortBy, setSortBy] = useState(initial.sortBy)
  const [sortOrder, setSortOrder] = useState(initial.sortOrder)
  const [page, setPage] = useState(initial.page)
  const [searchResetKey, setSearchResetKey] = useState(0)

  const [genreState, setGenreState] = useState({ status: 'loading', genres: [] })
  const [genreAttempt, setGenreAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    axios
      .get(`${API_URL}/genres`, { signal: controller.signal })
      .then((response) => {
        // Only genres that actually hold books make useful filters
        const active = response.data.filter((genre) => genre._count?.books > 0)
        setGenreState({ status: 'ready', genres: active })
      })
      .catch((error) => {
        if (!axios.isCancel(error)) setGenreState({ status: 'error', genres: [] })
      })
    return () => controller.abort()
  }, [genreAttempt])

  useEffect(() => {
    saveFilters({ search, genreId, sortBy, sortOrder, page })
  }, [search, genreId, sortBy, sortOrder, page])

  const handleSearch = useCallback((value) => {
    setSearch(value)
    setPage(1)
  }, [])

  const handleGenreSelect = useCallback((id) => {
    setGenreId(id)
    setPage(1)
  }, [])

  const handleSortByChange = useCallback((field) => {
    setSortBy(field)
    setPage(1)
  }, [])

  const toggleSortOrder = useCallback(() => {
    setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'))
    setPage(1)
  }, [])

  const retryGenres = useCallback(() => {
    setGenreState({ status: 'loading', genres: [] })
    setGenreAttempt((value) => value + 1)
  }, [])

  const resetFilters = useCallback(() => {
    setSearch(DEFAULT_FILTERS.search)
    setGenreId(DEFAULT_FILTERS.genreId)
    setSortBy(DEFAULT_FILTERS.sortBy)
    setSortOrder(DEFAULT_FILTERS.sortOrder)
    setPage(DEFAULT_FILTERS.page)
    setSearchResetKey((value) => value + 1)
  }, [])

  const scrollToTopOnPageChange = useCallback((nextPage) => {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return (
    <div className="space-y-8">
      <header className="max-w-3xl space-y-4 pt-2">
        <p className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          <span className="size-1.5 animate-pulse-dot rounded-full bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153)]" />
          Live catalog
        </p>
        <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl lg:text-6xl">
          Find your next <span className="text-gradient">read</span>
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
          Search the shelves by title or author. Filter by genre and see at a
          glance which copies are ready to borrow.
        </p>
      </header>

      <div className="space-y-4">
        <SearchBar
          key={searchResetKey}
          initialValue={search}
          onSearch={handleSearch}
        />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <GenreFilter
            genres={genreState.genres}
            status={genreState.status}
            selectedId={genreId}
            onSelect={handleGenreSelect}
            onRetry={retryGenres}
          />
          <SortControls
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortByChange={handleSortByChange}
            onToggleOrder={toggleSortOrder}
          />
        </div>
      </div>

      <BookGrid
        search={search}
        genreId={genreId}
        sortBy={sortBy}
        sortOrder={sortOrder}
        page={page}
        limit={PAGE_SIZE}
        onPageChange={scrollToTopOnPageChange}
        onResetFilters={resetFilters}
      />
    </div>
  )
}
