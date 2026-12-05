import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2, LogIn, Mail } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import PasswordField from '../components/PasswordField'
import { useAuth } from '../context/AuthContext'
import { parseAuthError } from '../lib/api'
import { validateLogin } from '../lib/validation'

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth()
  const location = useLocation()

  // Where to go next: the page that sent the visitor here, else the catalog
  const from = location.state?.from
  const destination = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : '/'

  const [form, setForm] = useState({ email: location.state?.email ?? '', password: '' })
  const [touched, setTouched] = useState({})
  const [apiError, setApiError] = useState({ message: '', fields: {} })
  const [submitting, setSubmitting] = useState(false)

  // Already signed in or just signed in: leave the form behind
  if (isAuthenticated) return <Navigate to={destination} replace />

  const clientErrors = validateLogin(form)
  const errorFor = (field) =>
    (touched[field] ? clientErrors[field] : undefined) ?? apiError.fields[field]

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setApiError({ message: '', fields: {} })
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((current) => ({ ...current, [name]: true }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setTouched({ email: true, password: true })
    if (Object.keys(clientErrors).length > 0) return

    setSubmitting(true)
    setApiError({ message: '', fields: {} })
    try {
      // Success flips isAuthenticated, which redirects through the Navigate above
      await login(form.email.trim(), form.password)
    } catch (error) {
      setApiError(parseAuthError(error))
      setSubmitting(false)
    }
  }

  const notice = location.state?.notice
  const gated = from && !notice

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Log in"
      subtitle="Sign in to book study spaces and keep your reading list with your account."
      footer={
        <>
          New to the library?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-semibold text-cyan-300 hover:text-cyan-200"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {notice && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {notice}
          </p>
        )}
        {gated && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100"
          >
            <LogIn className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Log in to continue to that page.
          </p>
        )}
        {apiError.message && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-up"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {apiError.message}
          </p>
        )}

        <FormField
          name="email"
          label="Email"
          type="email"
          icon={Mail}
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errorFor('email')}
          disabled={submitting}
        />
        <PasswordField
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={form.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errorFor('password')}
          disabled={submitting}
        />

        <button
          type="submit"
          disabled={submitting}
          className="press flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:shadow-glow-cyan disabled:pointer-events-none disabled:opacity-70"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Signing in
            </>
          ) : (
            <>
              <LogIn className="size-4" aria-hidden="true" />
              Log in
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  )
}
