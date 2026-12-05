import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Check, Loader2, Mail, User, UserPlus } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import PasswordField from '../components/PasswordField'
import { useAuth } from '../context/AuthContext'
import { parseAuthError } from '../lib/api'
import { PASSWORD_MIN, passwordStrength, validateRegister } from '../lib/validation'

const METER_COLORS = ['bg-slate-700', 'bg-rose-400', 'bg-amber-400', 'bg-cyan-400', 'bg-emerald-400']

function StrengthMeter({ password }) {
  const { score, label } = passwordStrength(password)
  const longEnough = password.length >= PASSWORD_MIN

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              segment <= score ? METER_COLORS[score] : 'bg-slate-800'
            }`}
          />
        ))}
      </div>
      <p className="flex items-center justify-between text-xs">
        <span
          className={`flex items-center gap-1.5 ${longEnough ? 'text-emerald-300' : 'text-slate-500'}`}
        >
          <Check className="size-3.5" aria-hidden="true" />
          At least {PASSWORD_MIN} characters
        </span>
        {label && <span className="font-semibold text-slate-300">{label}</span>}
      </p>
    </div>
  )
}

export default function RegisterPage() {
  const { isAuthenticated, register } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const from = location.state?.from
  const destination = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : '/'

  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [touched, setTouched] = useState({})
  const [apiError, setApiError] = useState({ message: '', fields: {} })
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) return <Navigate to={destination} replace />

  const clientErrors = validateRegister(form)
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
    setTouched({ name: true, email: true, password: true })
    if (Object.keys(clientErrors).length > 0) return

    setSubmitting(true)
    setApiError({ message: '', fields: {} })
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      })
    } catch (error) {
      if (error.afterRegister) {
        // The account exists but the automatic sign in failed, so hand over to the login form
        navigate('/login', {
          replace: true,
          state: {
            from,
            email: form.email.trim(),
            notice: 'Your account is ready. Log in to continue.',
          },
        })
        return
      }
      setApiError(parseAuthError(error))
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="Join the library"
      title="Create account"
      subtitle="Register as a patron to save a reading list and reserve study spaces."
      footer={
        <>
          Already registered?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-cyan-300 hover:text-cyan-200"
          >
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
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
          name="name"
          label="Name"
          icon={User}
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={form.name}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errorFor('name')}
          disabled={submitting}
        />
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
        <div className="space-y-3">
          <PasswordField
            name="password"
            autoComplete="new-password"
            placeholder="Choose a password"
            value={form.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errorFor('password')}
            disabled={submitting}
          />
          <StrengthMeter password={form.password} />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="press flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:shadow-glow-cyan disabled:pointer-events-none disabled:opacity-70"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Creating account
            </>
          ) : (
            <>
              <UserPlus className="size-4" aria-hidden="true" />
              Create account
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  )
}
