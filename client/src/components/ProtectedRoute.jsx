import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

// Renders its children for a signed in visitor and redirects everyone else to /login.
// This is a UX convenience only: the API guards verify the token on every request
export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isChecking } = useAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    // Remember where the visitor was headed so login can send them straight there
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (isChecking) {
    return (
      <div
        role="status"
        className="glass mx-auto flex max-w-sm items-center justify-center gap-3 rounded-2xl px-6 py-10 text-sm text-slate-300"
      >
        <Loader2 className="size-5 animate-spin text-cyan-300" aria-hidden="true" />
        Checking your session
      </div>
    )
  }

  return children
}
