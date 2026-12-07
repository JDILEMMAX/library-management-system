import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Loader2, ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import StateMessage from './StateMessage'

// Renders its children for a signed in visitor and redirects everyone else to /login.
// Pass role to also require that role. A signed in visitor with the wrong role sees a
// "no access" panel instead of being bounced to a login they have already completed.
// This is a UX convenience only: the API guards verify the token and role on every request
export default function ProtectedRoute({ children, role }) {
  const { isAuthenticated, isChecking, user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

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

  if (role && user?.role !== role) {
    return (
      <StateMessage
        role="alert"
        tone="error"
        icon={ShieldAlert}
        title="Librarian access only"
        description="This area is for library staff. Your account does not have permission to open it."
        actions={[{ label: 'Back to the catalog', onClick: () => navigate('/'), primary: true }]}
      />
    )
  }

  return children
}
