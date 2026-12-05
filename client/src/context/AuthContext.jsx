/* eslint-disable react-refresh/only-export-components --
   A context module co-locates the reducer, provider and hook on purpose */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from 'react'
import axios from 'axios'
import { API_URL } from '../lib/api'
import { decodeToken, isExpired, readToken, writeToken } from '../lib/jwt'
import { mergeGuestList } from '../lib/readingListStorage'

const AuthContext = createContext(null)

// status moves through a small state machine:
//   guest -> authenticated (LOGIN_SUCCESS)
//   checking -> authenticated (PROFILE_LOADED or SESSION_UNVERIFIED)
//   checking | authenticated -> guest (SESSION_INVALID or LOGOUT)
// "checking" means a stored token is being confirmed with GET /users/profile
const GUEST_STATE = { status: 'guest', token: null, userId: null, user: null, mergeNotice: null }

function initAuth() {
  const token = readToken()
  const payload = token ? decodeToken(token) : null
  if (!payload || isExpired(payload)) return GUEST_STATE
  // The user id comes straight from the token so the right reading list loads on first paint
  return { ...GUEST_STATE, status: 'checking', token, userId: payload.sub }
}

export function authReducer(state, action) {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      return {
        status: 'authenticated',
        token: action.token,
        userId: action.user.id,
        user: action.user,
        mergeNotice: action.mergeNotice,
      }
    case 'PROFILE_LOADED':
      return state.status === 'checking'
        ? { ...state, status: 'authenticated', user: action.user }
        : state
    case 'SESSION_UNVERIFIED': {
      // The API was unreachable, so trust the unexpired token and show what it carries
      if (state.status !== 'checking') return state
      const payload = decodeToken(state.token)
      return {
        ...state,
        status: 'authenticated',
        user: { id: state.userId, name: 'Member', email: '', role: payload?.role ?? 'PATRON' },
      }
    }
    case 'DISMISS_MERGE_NOTICE':
      return state.mergeNotice ? { ...state, mergeNotice: null } : state
    case 'SESSION_INVALID':
    case 'LOGOUT':
      return GUEST_STATE
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, undefined, initAuth)
  const { status, token } = state

  // The token in localStorage always mirrors the token in state
  useEffect(() => {
    writeToken(token)
  }, [token])

  // Restoring a session: confirm the stored token with the API
  useEffect(() => {
    if (status !== 'checking') return
    const controller = new AbortController()

    axios
      .get(`${API_URL}/users/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      })
      .then((response) => dispatch({ type: 'PROFILE_LOADED', user: response.data }))
      .catch((error) => {
        if (axios.isCancel(error)) return
        const code = error.response?.status
        dispatch({ type: code === 401 || code === 404 ? 'SESSION_INVALID' : 'SESSION_UNVERIFIED' })
      })

    return () => controller.abort()
  }, [status, token])

  const login = useCallback(async (email, password) => {
    const { data } = await axios.post(`${API_URL}/auth/login`, { email, password })
    // Stretch goal: fold the guest list into the account before the owner switches
    const merge = mergeGuestList(data.user.id)
    dispatch({
      type: 'LOGIN_SUCCESS',
      token: data.accessToken,
      user: data.user,
      mergeNotice: merge.added > 0 ? merge : null,
    })
    return data.user
  }, [])

  // The API returns the new user but no token, so signing in follows registration
  const register = useCallback(
    async ({ name, email, password }) => {
      await axios.post(`${API_URL}/auth/register`, { name, email, password })
      try {
        return await login(email, password)
      } catch (error) {
        error.afterRegister = true
        throw error
      }
    },
    [login],
  )

  const logout = useCallback(() => dispatch({ type: 'LOGOUT' }), [])
  const dismissMergeNotice = useCallback(() => dispatch({ type: 'DISMISS_MERGE_NOTICE' }), [])

  const value = useMemo(
    () => ({
      status: state.status,
      token: state.token,
      userId: state.userId,
      user: state.user,
      mergeNotice: state.mergeNotice,
      isAuthenticated: Boolean(state.token),
      isChecking: state.status === 'checking',
      login,
      register,
      logout,
      dismissMergeNotice,
    }),
    [state, login, register, logout, dismissMergeNotice],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}
