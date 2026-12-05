/* eslint-disable react-refresh/only-export-components --
   A context module co-locates the reducer, provider and hook on purpose */
import { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import { useAuth } from './AuthContext'
import {
  loadList,
  ownerFor,
  saveList,
  storageKeyFor,
  toSnapshot,
} from '../lib/readingListStorage'

const ReadingListContext = createContext(null)

// Every way the list is allowed to change lives in this one function.
// HYDRATE replaces the list wholesale when the owner changes or another tab edits it.
export function readingListReducer(state, action) {
  switch (action.type) {
    case 'ADD_BOOK': {
      const book = toSnapshot(action.payload)
      // Duplicate prevention: a saved book is never added twice
      if (!book || state.some((saved) => saved.id === book.id)) return state
      return [...state, { ...book, savedAt: new Date().toISOString() }]
    }
    case 'REMOVE_BOOK': {
      const next = state.filter((saved) => saved.id !== action.payload)
      return next.length === state.length ? state : next
    }
    case 'CLEAR_LIST':
      return state.length === 0 ? state : []
    case 'HYDRATE':
      return action.payload
    default:
      return state
  }
}

export function ReadingListProvider({ children }) {
  const { userId } = useAuth()
  // Guests and each signed in user get a separate localStorage slot
  const owner = ownerFor(userId)

  const [readingList, dispatch] = useReducer(readingListReducer, owner, loadList)
  const [hydratedOwner, setHydratedOwner] = useState(owner)

  // Logging in or out swaps the list. Adjusting state during render avoids a stale
  // frame of the previous owner's books and the extra render an effect would cost
  if (hydratedOwner !== owner) {
    setHydratedOwner(owner)
    dispatch({ type: 'HYDRATE', payload: loadList(owner) })
  }

  // Persist to localStorage after every change
  useEffect(() => {
    saveList(owner, readingList)
  }, [owner, readingList])

  // Keep several tabs in sync with the same slot
  useEffect(() => {
    const key = storageKeyFor(owner)
    const handleStorage = (event) => {
      if (event.key === key || event.key === null) {
        dispatch({ type: 'HYDRATE', payload: loadList(owner) })
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [owner])

  const value = useMemo(() => {
    const savedIds = new Set(readingList.map((book) => book.id))
    return {
      readingList,
      count: readingList.length,
      dispatch,
      isSaved: (id) => savedIds.has(id),
      addBook: (book) => dispatch({ type: 'ADD_BOOK', payload: book }),
      removeBook: (id) => dispatch({ type: 'REMOVE_BOOK', payload: id }),
      clearList: () => dispatch({ type: 'CLEAR_LIST' }),
      toggleBook: (book) =>
        dispatch(
          savedIds.has(book.id)
            ? { type: 'REMOVE_BOOK', payload: book.id }
            : { type: 'ADD_BOOK', payload: book },
        ),
    }
  }, [readingList])

  return <ReadingListContext.Provider value={value}>{children}</ReadingListContext.Provider>
}

export function useReadingList() {
  const context = useContext(ReadingListContext)
  if (!context) throw new Error('useReadingList must be used inside a ReadingListProvider')
  return context
}
