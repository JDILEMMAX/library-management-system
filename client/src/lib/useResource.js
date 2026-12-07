import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { API_URL, authConfig, describeError } from './api'

// GET a path (optionally with a bearer token) and keep the last good data while a
// reload runs. Pass a null path to stay idle, for example while signed out
export function useResource(path, token = null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, data: null, error: null })
  const key = `${path}|${token}|${attempt}`

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()

    axios
      .get(`${API_URL}${path}`, { ...(token ? authConfig(token) : {}), signal: controller.signal })
      .then((response) => setResult({ key, data: response.data, error: null }))
      .catch((error) => {
        if (axios.isCancel(error)) return
        setResult({ key, data: null, error: describeError(error) })
      })

    // A newer request supersedes this one so a slow answer can never overwrite fresh data
    return () => controller.abort()
  }, [path, token, key])

  const reload = useCallback(() => setAttempt((value) => value + 1), [])
  const isCurrent = result.key === key

  return {
    data: path ? result.data : null,
    error: path && isCurrent ? result.error : null,
    loading: Boolean(path) && !isCurrent,
    reload,
  }
}
