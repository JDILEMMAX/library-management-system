const STORAGE_KEY = 'catalog-filters'

export const PAGE_SIZE = 12

export const DEFAULT_FILTERS = {
  search: '',
  genreId: null,
  sortBy: 'title',
  sortOrder: 'asc',
  page: 1,
}

const isPositiveInt = (value) => Number.isInteger(value) && value > 0

function readStored() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

// Filters survive a trip to a book page and back within the same tab
export function loadFilters(overrides = {}) {
  const merged = { ...readStored(), ...overrides }
  return {
    search: typeof merged.search === 'string' ? merged.search : DEFAULT_FILTERS.search,
    genreId: isPositiveInt(merged.genreId) ? merged.genreId : DEFAULT_FILTERS.genreId,
    sortBy: merged.sortBy === 'author' ? 'author' : DEFAULT_FILTERS.sortBy,
    sortOrder: merged.sortOrder === 'desc' ? 'desc' : DEFAULT_FILTERS.sortOrder,
    page: isPositiveInt(merged.page) ? merged.page : DEFAULT_FILTERS.page,
  }
}

export function saveFilters(filters) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(filters))
  } catch {
    // Storage can be unavailable in private mode, so persistence is best effort
  }
}
