import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  DoorOpen,
  Info,
  MapPin,
  RotateCcw,
  Users,
} from 'lucide-react'
import FormField from '../components/FormField'
import { useAuth } from '../context/AuthContext'
import {
  CLOSING_TIME,
  MAX_DAYS_AHEAD,
  OPENING_TIME,
  SPACES,
  formatDuration,
  formatLocalDate,
  getDuration,
  validateBooking,
} from '../lib/booking'

const EMPTY_FORM = { spaceId: '', date: '', startTime: '', endTime: '' }
const ALL_TOUCHED = { spaceId: true, date: true, startTime: true, endTime: true }

function formatLongDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en', { dateStyle: 'full' }).format(new Date(year, month - 1, day))
}

function RoomPreview({ space }) {
  if (!space) {
    return (
      <div className="glass-inset flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl p-6 text-center text-sm text-slate-500">
        <DoorOpen className="size-7 text-slate-600" aria-hidden="true" />
        Pick a study space to see its details
      </div>
    )
  }

  return (
    <div
      key={space.id}
      data-testid="room-preview"
      className="relative overflow-hidden rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/10 via-slate-900/60 to-emerald-500/10 p-5 animate-fade-up"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-cyan-400/20 blur-3xl" />
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-cyan-400/80">
        {space.kind}
      </p>
      <h3 className="mt-1 text-2xl font-semibold">{space.name}</h3>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-slate-500">
            <Users className="size-3.5" aria-hidden="true" />
            Seats
          </dt>
          <dd className="mt-1 font-semibold text-slate-100">{space.seats}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-slate-500">
            <MapPin className="size-3.5" aria-hidden="true" />
            Location
          </dt>
          <dd className="mt-1 font-semibold text-slate-100">{space.floor}</dd>
        </div>
      </dl>
      <ul className="mt-4 flex flex-wrap gap-2">
        {space.features.map((feature) => (
          <li
            key={feature}
            className="rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1 text-xs text-slate-300"
          >
            {feature}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Confirmation({ request, space, user, onReset }) {
  const payload = {
    spaceId: Number(request.spaceId),
    date: request.date,
    startTime: request.startTime,
    endTime: request.endTime,
  }

  return (
    <section
      aria-labelledby="confirmation-heading"
      data-testid="booking-confirmation"
      className="glass-strong relative mx-auto max-w-2xl overflow-hidden rounded-3xl p-6 sm:p-8 animate-fade-up"
    >
      <div className="pointer-events-none absolute -top-16 left-1/2 size-52 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="relative space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid size-16 place-items-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shadow-glow-emerald">
            <CheckCircle2 className="size-8 animate-pop" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h2 id="confirmation-heading" className="text-3xl font-semibold">
            Booking request ready
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            Your request for <strong className="text-slate-100">{space.name}</strong> passed every
            check and is formatted for the booking API. It has not been sent yet because the
            endpoint arrives next week.
          </p>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            ['Reference', request.reference],
            ['Requested by', user?.name ?? 'Member'],
            ['Space', `${space.name}, ${space.floor}`],
            ['Date', formatLongDate(request.date)],
            ['Time', `${request.startTime} to ${request.endTime}`],
            ['Duration', formatDuration(getDuration(request))],
          ].map(([term, detail]) => (
            <div key={term} className="glass-inset rounded-xl px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {term}
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-100">{detail}</dd>
            </div>
          ))}
        </dl>

        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            Payload for POST /bookings
          </p>
          <pre className="glass-inset overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed text-emerald-200">
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="press inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Make another request
          </button>
          <Link
            to="/"
            className="press inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-600 hover:bg-slate-800"
          >
            Back to the catalog
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default function SpaceBookingPage() {
  const { user } = useAuth()
  const [form, setForm] = useState(EMPTY_FORM)
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(null)

  const now = new Date()
  const today = formatLocalDate(now)
  const lastDay = new Date(now)
  lastDay.setDate(lastDay.getDate() + MAX_DAYS_AHEAD)

  const errors = validateBooking(form, now)
  const errorFor = (field) => (touched[field] ? errors[field] : undefined)
  const space = SPACES.find((item) => String(item.id) === form.spaceId)
  const duration = getDuration(form)

  // One handler for every field, keyed by the input name
  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((current) => ({ ...current, [name]: true }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    setTouched(ALL_TOUCHED)
    if (Object.keys(errors).length > 0) return
    const reference = `REQ-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
    setSubmitted({ ...form, reference })
  }

  const reset = () => {
    setForm(EMPTY_FORM)
    setTouched({})
    setSubmitted(null)
  }

  if (submitted) {
    const bookedSpace = SPACES.find((item) => String(item.id) === submitted.spaceId)
    return <Confirmation request={submitted} space={bookedSpace} user={user} onReset={reset} />
  }

  return (
    <div className="space-y-8">
      <header className="max-w-3xl space-y-4 pt-2">
        <p className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          <Clock className="size-3.5" aria-hidden="true" />
          Open {OPENING_TIME} to {CLOSING_TIME}
        </p>
        <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl">
          Reserve a <span className="text-gradient">study space</span>
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
          Choose a room and a time slot. Sessions run from 30 minutes up to 4 hours.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-label="Space booking"
          className="glass-strong space-y-5 rounded-3xl p-5 sm:p-8"
        >
          <FormField
            as="select"
            name="spaceId"
            label="Study space"
            icon={DoorOpen}
            value={form.spaceId}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errorFor('spaceId')}
          >
            <option value="">Select a study space</option>
            {SPACES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.seats} {item.seats === 1 ? 'seat' : 'seats'})
              </option>
            ))}
          </FormField>

          <FormField
            name="date"
            label="Date"
            type="date"
            icon={CalendarDays}
            min={today}
            max={formatLocalDate(lastDay)}
            value={form.date}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errorFor('date')}
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              name="startTime"
              label="Start time"
              type="time"
              icon={Clock}
              min={OPENING_TIME}
              max={CLOSING_TIME}
              step={900}
              value={form.startTime}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errorFor('startTime')}
            />
            <FormField
              name="endTime"
              label="End time"
              type="time"
              icon={Clock}
              min={OPENING_TIME}
              max={CLOSING_TIME}
              step={900}
              value={form.endTime}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errorFor('endTime')}
            />
          </div>

          <p
            aria-live="polite"
            className="flex min-h-6 items-center gap-2 text-sm text-slate-400"
          >
            {duration ? (
              <>
                <Clock className="size-4 text-emerald-300" aria-hidden="true" />
                Session length:{' '}
                <span className="font-semibold text-emerald-200">{formatDuration(duration)}</span>
              </>
            ) : (
              <>
                <Info className="size-4 text-slate-600" aria-hidden="true" />
                Times use the 24 hour clock
              </>
            )}
          </p>

          <button
            type="submit"
            className="press flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:shadow-glow-cyan"
          >
            <CalendarDays className="size-4" aria-hidden="true" />
            Request Booking
          </button>
        </form>

        <aside aria-label="Selected space" className="space-y-4 lg:sticky lg:top-24">
          <RoomPreview space={space} />
          <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Live availability and conflict checks arrive with the booking API next week. For now
            the form validates your request and shows the payload it will send.
          </p>
        </aside>
      </div>
    </div>
  )
}
