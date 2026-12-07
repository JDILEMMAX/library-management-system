import { useState } from 'react'
import axios from 'axios'
import { CalendarCheck, CalendarClock, Loader2, X } from 'lucide-react'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { formatLocalDate } from '../lib/booking'
import StatusBadge from './StatusBadge'

function formatDay(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(
    new Date(year, month - 1, day),
  )
}

// The signed in patron's own bookings with a cancel button for the ones still ahead
export default function BookingHistory({ bookings, loading, error, token, onChanged }) {
  const [busyId, setBusyId] = useState(null)
  const [failure, setFailure] = useState(null)
  const today = formatLocalDate(new Date())

  const cancel = async (id) => {
    setBusyId(id)
    setFailure(null)
    try {
      await axios.patch(`${API_URL}/bookings/${id}/cancel`, null, authConfig(token))
      onChanged()
    } catch (err) {
      setFailure({ id, message: apiMessage(err) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section aria-labelledby="history-heading" className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 id="history-heading" className="text-2xl font-semibold">
          Your bookings
        </h2>
        {bookings && (
          <p className="font-mono text-sm text-slate-500">
            {bookings.length} {bookings.length === 1 ? 'booking' : 'bookings'}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="glass rounded-2xl border-rose-500/30 px-5 py-4 text-sm text-rose-200">
          Could not load your bookings. They will appear here once the server responds.
        </p>
      )}

      {!error && !bookings && loading && (
        <div aria-busy="true" className="space-y-3">
          {[0, 1].map((slot) => (
            <div key={slot} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      )}

      {bookings && bookings.length === 0 && (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-5 text-sm text-slate-400">
          <CalendarClock className="size-5 text-slate-600" aria-hidden="true" />
          No bookings yet. Your confirmed rooms will be listed here.
        </div>
      )}

      {bookings && bookings.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {bookings.map((booking) => {
            const upcoming = booking.status === 'CONFIRMED' && booking.date >= today
            return (
              <li
                key={booking.id}
                data-testid="booking-item"
                className={`glass flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl p-4 transition-opacity ${
                  booking.status === 'CANCELLED' ? 'opacity-60' : ''
                }`}
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
                  <CalendarCheck className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-100">{booking.space.name}</p>
                  <p className="text-sm text-slate-400">
                    {formatDay(booking.date)} <span className="block font-mono text-slate-300 sm:ml-1.5 sm:inline">{booking.startTime} to {booking.endTime}</span>
                  </p>
                  {failure?.id === booking.id && (
                    <p role="alert" className="mt-1 text-xs text-rose-300">
                      {failure.message}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={booking.status} />
                  {upcoming && (
                    <button
                      type="button"
                      onClick={() => cancel(booking.id)}
                      disabled={busyId === booking.id}
                      aria-label={`Cancel booking for ${booking.space.name} on ${booking.date}`}
                      className="press grid size-9 place-items-center rounded-lg border border-slate-700 text-slate-400 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
                    >
                      {busyId === booking.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <X className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
