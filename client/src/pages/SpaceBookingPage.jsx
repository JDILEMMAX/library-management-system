import { useRef, useState } from 'react'
import axios from 'axios'
import {
  AlertCircle,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  Clock,
  DoorOpen,
  Info,
  Loader2,
  MapPin,
  RotateCcw,
  RefreshCw,
  Users,
} from 'lucide-react'
import BookingHistory from '../components/BookingHistory'
import FormField from '../components/FormField'
import StatusBadge from '../components/StatusBadge'
import WeeklyCalendar from '../components/WeeklyCalendar'
import { useAuth } from '../context/AuthContext'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import {
  CLOSING_TIME,
  MAX_DAYS_AHEAD,
  OPENING_TIME,
  formatDuration,
  formatLocalDate,
  getDuration,
  validateBooking,
} from '../lib/booking'
import { mondayOf } from '../lib/calendar'
import { useResource } from '../lib/useResource'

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
      className="relative overflow-clip rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/10 via-slate-900/60 to-emerald-500/10 p-5 animate-fade-up"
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

function Confirmation({ booking, user, onReset }) {
  const reference = `BK-${String(booking.id).padStart(4, '0')}`
  const duration = getDuration(booking)

  return (
    <section
      aria-labelledby="confirmation-heading"
      data-testid="booking-confirmation"
      className="glass-strong relative mx-auto max-w-2xl overflow-clip rounded-3xl p-6 sm:p-8 animate-fade-up"
    >
      <div className="pointer-events-none absolute -top-16 left-1/2 size-52 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="relative space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid size-16 place-items-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shadow-glow-emerald">
            <CheckCircle2 className="size-8 animate-pop" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h2 id="confirmation-heading" className="text-3xl font-semibold">
            Booking confirmed
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            <strong className="text-slate-100">{booking.space.name}</strong> is reserved for you.
            No one else can book it for this time slot.
          </p>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            ['Reference', reference],
            ['Booked by', user?.name ?? 'Member'],
            ['Space', `${booking.space.name}, ${booking.space.floor}`],
            ['Date', formatLongDate(booking.date)],
            ['Time', `${booking.startTime} to ${booking.endTime}`],
            ['Duration', duration ? formatDuration(duration) : ''],
          ].map(([term, detail]) => (
            <div key={term} className="glass-inset rounded-xl px-4 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                {term}
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold text-slate-100">{detail}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <StatusBadge status={booking.status} />
          <button
            type="button"
            onClick={onReset}
            className="press inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Book another slot
          </button>
        </div>
      </div>
    </section>
  )
}

// Server answers worth showing differently: 409 is a clash, everything else a plain error
function ServerNotice({ failure }) {
  const clash = failure.status === 409
  const Icon = clash ? CalendarX2 : AlertCircle

  return (
    <div
      role="alert"
      data-testid={clash ? 'booking-conflict' : 'booking-error'}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 animate-fade-up ${
        clash
          ? 'border-amber-400/40 bg-amber-500/10 text-amber-100'
          : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
      }`}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5 text-sm">
        <p className="font-semibold">{clash ? 'That slot is already taken' : 'The booking could not be saved'}</p>
        <p className={clash ? 'text-amber-100/80' : 'text-rose-200/80'}>{failure.message}</p>
        {clash && (
          <p className="text-amber-100/70">Try a different time or pick another room.</p>
        )}
      </div>
    </div>
  )
}

export default function SpaceBookingPage() {
  const { user, token, logout } = useAuth()
  const spacesResource = useResource('/spaces')
  const history = useResource('/bookings', token)
  const spaces = spacesResource.data ?? []
  const formRef = useRef(null)

  const [form, setForm] = useState(EMPTY_FORM)
  const [touched, setTouched] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState(null)
  const [confirmed, setConfirmed] = useState(null)

  const now = new Date()
  const today = formatLocalDate(now)
  const [weekStart, setWeekStart] = useState(() => mondayOf(today))
  const lastDay = new Date(now)
  lastDay.setDate(lastDay.getDate() + MAX_DAYS_AHEAD)

  const errors = validateBooking(form, now, spaces)
  const errorFor = (field) => (touched[field] ? errors[field] : undefined)
  const space = spaces.find((item) => String(item.id) === form.spaceId)
  // Public route, so no token. Idle until a room is chosen
  const availability = useResource(
    space ? `/bookings/availability?spaceId=${space.id}&weekStart=${weekStart}` : null,
  )
  const duration = getDuration(form)

  // One handler for every field, keyed by the input name
  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setFailure(null)
    // Choosing a date in the form brings its week into the calendar
    if (name === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) setWeekStart(mondayOf(value))
  }

  // A click on an open calendar slot fills the form and scrolls it into view
  const handlePick = (slot) => {
    setForm((current) => ({ ...current, ...slot }))
    setTouched({})
    setFailure(null)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    formRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' })
  }

  const handleBlur = (event) => {
    const { name } = event.target
    setTouched((current) => ({ ...current, [name]: true }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    setTouched(ALL_TOUCHED)
    // The client checks first for quick feedback. The API repeats every check
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    setFailure(null)
    try {
      const { data } = await axios.post(
        `${API_URL}/bookings`,
        {
          spaceId: Number(form.spaceId),
          date: form.date,
          startTime: form.startTime,
          endTime: form.endTime,
        },
        authConfig(token),
      )
      setConfirmed(data)
      history.reload()
      availability.reload()
    } catch (error) {
      if (error.response?.status === 401) {
        // The token was rejected, so drop the session and let the route guard take over
        logout()
        return
      }
      setFailure({ status: error.response?.status ?? null, message: apiMessage(error) })
      // Someone else may have just taken the slot, so show the grid as it is now
      if (error.response?.status === 409) availability.reload()
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setForm(EMPTY_FORM)
    setTouched({})
    setFailure(null)
    setConfirmed(null)
  }

  return (
    <div className="space-y-12">
      {confirmed ? (
        <Confirmation booking={confirmed} user={user} onReset={reset} />
      ) : (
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
              Choose a room and a time slot. Sessions run from 30 minutes up to 4 hours and a
              confirmed slot is yours alone.
            </p>
          </header>

          <div className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              noValidate
              aria-label="Space booking"
              className="glass-strong space-y-5 rounded-3xl p-5 sm:p-8"
            >
              {spacesResource.error && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle className="size-4" aria-hidden="true" />
                    The list of study spaces did not load.
                  </span>
                  <button
                    type="button"
                    onClick={spacesResource.reload}
                    className="press inline-flex items-center gap-1.5 font-semibold text-rose-100 hover:text-white"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    Try again
                  </button>
                </div>
              )}

              {failure && <ServerNotice failure={failure} />}

              <FormField
                as="select"
                name="spaceId"
                label="Study space"
                icon={DoorOpen}
                value={form.spaceId}
                onChange={handleChange}
                onBlur={handleBlur}
                error={errorFor('spaceId')}
                disabled={spacesResource.loading && spaces.length === 0}
              >
                <option value="">
                  {spacesResource.loading && spaces.length === 0 ? 'Loading spaces' : 'Select a study space'}
                </option>
                {spaces.map((item) => (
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

              <p aria-live="polite" className="flex min-h-6 items-center gap-2 text-sm text-slate-400">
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
                disabled={submitting}
                className="press flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:shadow-glow-cyan disabled:pointer-events-none disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Checking availability
                  </>
                ) : (
                  <>
                    <CalendarDays className="size-4" aria-hidden="true" />
                    Request Booking
                  </>
                )}
              </button>
            </form>

            <aside aria-label="Selected space" className="space-y-4 lg:sticky lg:top-24">
              <RoomPreview space={space} />
              <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                The server checks every request against confirmed bookings, so two people can
                never hold the same room at the same time.
              </p>
            </aside>
          </div>
        </div>
      )}

      {!confirmed && (
        <WeeklyCalendar
          space={space}
          weekStart={weekStart}
          availability={availability}
          selection={form}
          onWeekChange={setWeekStart}
          onPick={handlePick}
          now={now}
        />
      )}

      <BookingHistory
        bookings={history.data}
        loading={history.loading}
        error={history.error}
        token={token}
        onChanged={history.reload}
      />
    </div>
  )
}
