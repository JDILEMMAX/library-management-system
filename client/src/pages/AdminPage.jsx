import { useState } from 'react'
import { AlarmClock, BookMarked, CalendarRange, Coins, Hourglass, RefreshCw, ShieldCheck } from 'lucide-react'
import AdminBookings from '../components/AdminBookings'
import AdminBorrowRequests from '../components/AdminBorrowRequests'
import { useAuth } from '../context/AuthContext'
import { formatFine } from '../lib/borrow'
import { useResource } from '../lib/useResource'

const TABS = [
  { id: 'requests', label: 'Borrow requests', icon: BookMarked },
  { id: 'bookings', label: 'Space bookings', icon: CalendarRange },
]

function Stat({ icon: Icon, label, value, tone, testId }) {
  const tones = {
    cyan: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300',
    amber: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    rose: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
    emerald: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  }

  return (
    <div className="glass flex items-center gap-3 rounded-2xl p-4">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl border ${tones[tone]}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">{label}</p>
        <p data-testid={testId} className="font-display text-2xl font-semibold text-slate-50">
          {value}
        </p>
      </div>
    </div>
  )
}

// Librarian console. The route guard hides it from patrons and the API refuses their tokens
export default function AdminPage() {
  const { token } = useAuth()
  const [tab, setTab] = useState('requests')
  const requests = useResource('/admin/borrow-requests', token)
  const bookings = useResource('/admin/bookings', token)

  const list = requests.data ?? []
  const waiting = list.filter((request) => request.status === 'REQUESTED').length
  const onLoan = list.filter((request) => ['BORROWED', 'OVERDUE'].includes(request.status)).length
  const overdue = list.filter((request) => request.status === 'OVERDUE').length
  const fines = list.reduce((sum, request) => sum + (request.fineAmount ?? 0), 0)

  const refresh = () => {
    requests.reload()
    bookings.reload()
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.25em] text-emerald-300">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Librarian console
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Circulation desk</h1>
          <p className="max-w-xl text-slate-400">
            Approve requests, hand books over, check them back in and watch the study rooms.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="press inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-cyan-500/50 hover:text-cyan-100"
        >
          <RefreshCw
            className={`size-4 ${requests.loading || bookings.loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Hourglass} label="Waiting" value={waiting} tone="amber" testId="stat-waiting" />
        <Stat icon={BookMarked} label="On loan" value={onLoan} tone="cyan" testId="stat-on-loan" />
        <Stat icon={AlarmClock} label="Overdue" value={overdue} tone="rose" testId="stat-overdue" />
        <Stat icon={Coins} label="Fines charged" value={formatFine(fines)} tone="emerald" testId="stat-fines" />
      </section>

      <div className="space-y-5">
        <div role="tablist" aria-label="Console sections" className="flex gap-1 border-b border-slate-800">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={active}
                aria-controls={`panel-${id}`}
                onClick={() => setTab(id)}
                className={`press -mb-px inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${
                  active
                    ? 'border-cyan-400 text-cyan-100'
                    : 'border-transparent text-slate-500 hover:text-slate-200'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'requests' ? (
            <AdminBorrowRequests
              requests={requests.data}
              loading={requests.loading}
              error={requests.error}
              token={token}
              onChanged={requests.reload}
            />
          ) : (
            <AdminBookings
              bookings={bookings.data}
              loading={bookings.loading}
              error={bookings.error}
              token={token}
              onChanged={bookings.reload}
            />
          )}
        </div>
      </div>
    </div>
  )
}
