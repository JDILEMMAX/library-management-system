import { useState } from 'react'
import axios from 'axios'
import { CalendarCheck, CalendarX2, Loader2 } from 'lucide-react'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { formatLocalDate } from '../lib/booking'
import StatusBadge from './StatusBadge'

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function formatDay(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(
    new Date(year, month - 1, day),
  )
}

function BookingRow({ booking, token, today, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const cancel = async () => {
    setBusy(true)
    setMessage('')
    try {
      await axios.patch(`${API_URL}/admin/bookings/${booking.id}/cancel`, null, authConfig(token))
      onChanged()
    } catch (error) {
      setMessage(apiMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const upcoming = booking.status === 'CONFIRMED' && booking.date >= today

  return (
    <li
      data-testid="admin-booking"
      className={`glass flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl p-4 ${
        booking.status === 'CANCELLED' ? 'opacity-60' : ''
      }`}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
        <CalendarCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate font-semibold text-slate-100">{booking.space.name}</p>
        <p className="text-sm text-slate-400">
          {formatDay(booking.date)}{' '}
          <span className="block font-mono text-slate-300 sm:ml-1.5 sm:inline">
            {booking.startTime} to {booking.endTime}
          </span>
        </p>
        {message && (
          <p role="alert" className="mt-1 text-xs text-rose-300">
            {message}
          </p>
        )}
      </div>
      <div className="min-w-0 basis-40 text-sm">
        <p className="truncate font-medium text-slate-200">{booking.user.name}</p>
        <p className="truncate text-xs text-slate-500">{booking.user.email}</p>
      </div>
      <div className="flex items-center gap-2">
        <StatusBadge status={booking.status} />
        {upcoming && (
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="press inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CalendarX2 className="size-4" aria-hidden="true" />
            )}
            Cancel
          </button>
        )}
      </div>
    </li>
  )
}

export default function AdminBookings({ bookings, loading, error, token, onChanged }) {
  const [filter, setFilter] = useState('ALL')
  const [spaceName, setSpaceName] = useState('ALL')
  const today = formatLocalDate(new Date())

  if (error) {
    return (
      <p role="alert" className="glass rounded-2xl border-rose-500/30 px-5 py-4 text-sm text-rose-200">
        Could not load bookings. Reload the page to try again.
      </p>
    )
  }
  if (!bookings) {
    return (
      <div aria-busy={loading} className="space-y-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="skeleton h-20 rounded-2xl" />
        ))}
      </div>
    )
  }

  const spaces = [...new Set(bookings.map((booking) => booking.space.name))].sort()
  const visible = bookings.filter(
    (booking) =>
      (filter === 'ALL' || booking.status === filter) &&
      (spaceName === 'ALL' || booking.space.name === spaceName),
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`press rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                filter === value
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                  : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-400">
          Room
          <select
            value={spaceName}
            onChange={(event) => setSpaceName(event.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950/60 px-2.5 py-1.5 text-sm text-slate-100 [color-scheme:dark]"
          >
            <option value="ALL">All rooms</option>
            {spaces.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-6 text-sm text-slate-400">
          <CalendarX2 className="size-5 text-slate-600" aria-hidden="true" />
          No bookings match these filters.
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((booking) => (
            <BookingRow key={booking.id} booking={booking} token={token} today={today} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </div>
  )
}
