import { startTransition } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BookMarked, CalendarClock, Library, LogIn, LogOut, ShieldCheck, UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useReadingList } from '../context/ReadingListContext'

const LINKS = [
  { to: '/', label: 'Catalog', icon: Library },
  { to: '/reading-list', label: 'Reading List', icon: BookMarked },
  { to: '/bookings', label: 'Space Booking', icon: CalendarClock },
]

// Only librarians see this link. The /admin route and the API enforce the role separately
const ADMIN_LINK = { to: '/admin', label: 'Admin', icon: ShieldCheck }

function CountBadge({ count }) {
  if (count === 0) return null
  // Keyed by the count so every change replays the pop animation
  return (
    <span
      key={count}
      data-testid="reading-list-count"
      aria-hidden="true"
      className="grid h-[1.15rem] min-w-[1.15rem] animate-pop place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-emerald-400 px-1 font-mono text-[10px] font-bold leading-none text-slate-950 shadow-[0_0_10px_rgb(34_211_238/0.6)]"
    >
      {count}
    </span>
  )
}

function DesktopLink({ to, label, active, count }) {
  return (
    <NavLink
      to={to}
      end
      aria-current={active ? 'page' : undefined}
      aria-label={count > 0 ? `${label}, ${count} saved` : undefined}
      className={`press relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold lg:px-4 ${
        active ? 'text-cyan-100' : 'text-slate-400 hover:text-slate-100'
      }`}
    >
      {label}
      {count !== undefined && <CountBadge count={count} />}
      <span
        className={`absolute inset-x-3.5 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 shadow-[0_0_10px_rgb(34_211_238)] transition-all duration-300 ${
          active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
        }`}
      />
    </NavLink>
  )
}

function TabLink({ to, label, icon: Icon, active, count }) {
  return (
    <NavLink
      to={to}
      end
      aria-current={active ? 'page' : undefined}
      aria-label={count > 0 ? `${label}, ${count} saved` : label}
      className={`press relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${
        active ? 'text-cyan-100' : 'text-slate-500'
      }`}
    >
      <span
        className={`absolute inset-x-6 top-0 h-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 shadow-[0_0_10px_rgb(34_211_238)] transition-all duration-300 ${
          active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
        }`}
      />
      <span className="relative">
        <Icon className="size-5" aria-hidden="true" />
        {count !== undefined && (
          <span className="absolute -right-3 -top-2">
            <CountBadge count={count} />
          </span>
        )}
      </span>
      {label}
    </NavLink>
  )
}

function AuthControls() {
  const { isAuthenticated, user, logout } = useAuth()
  const navigate = useNavigate()

  if (!isAuthenticated) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2">
        <Link
          to="/login"
          className="press flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800/70 hover:text-slate-50"
        >
          <LogIn className="hidden size-4 sm:block" aria-hidden="true" />
          Log in
        </Link>
        <Link
          to="/register"
          className="press flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan"
        >
          <UserPlus className="hidden size-4 sm:block" aria-hidden="true" />
          Register
        </Link>
      </div>
    )
  }

  const name = user?.name ?? 'Member'
  const role = user?.role === 'LIBRARIAN' ? 'Librarian' : 'Patron'

  return (
    <div className="flex items-center gap-2">
      <div
        data-testid="user-badge"
        className="glass-inset flex items-center gap-2.5 rounded-xl p-1.5 sm:pr-3"
        title={user?.email || undefined}
      >
        <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 font-display text-sm font-bold text-slate-950">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden min-w-0 flex-col leading-tight sm:flex">
          <span className="max-w-[9rem] truncate text-sm font-semibold text-slate-100">{name}</span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-300">
            {role}
          </span>
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          // One transition so the new route and the guest state commit together. Otherwise a
          // protected page would see the logout first and redirect to /login instead of home
          startTransition(() => {
            navigate('/')
            logout()
          })
        }}
        className="press flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-300 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200"
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Log out</span>
        <span className="sr-only sm:hidden">Log out</span>
      </button>
    </div>
  )
}

export default function Navbar() {
  const { pathname } = useLocation()
  const { count } = useReadingList()
  const { user } = useAuth()
  const links = user?.role === 'LIBRARIAN' ? [...LINKS, ADMIN_LINK] : LINKS

  // The catalog stays highlighted while browsing a single book
  const isActive = (to) => (to === '/' ? pathname === '/' || pathname.startsWith('/books/') : pathname === to)
  const countFor = (to) => (to === '/reading-list' ? count : undefined)

  return (
    <>
      <header className="glass-strong sticky top-0 z-40 rounded-none border-x-0 border-t-0">
        <nav
          aria-label="Primary"
          className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
        >
          <Link to="/" className="group flex shrink-0 items-center gap-3" aria-label="Obsidian Library home">
            <span className="relative grid size-10 place-items-center rounded-xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/25 to-emerald-500/20 shadow-glow-cyan transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
              <Library className="size-5 text-cyan-200" aria-hidden="true" />
            </span>
            <span className="hidden flex-col leading-none min-[420px]:flex">
              <span className="font-display text-lg font-semibold tracking-tight text-slate-50">
                Obsidian Library
              </span>
              <span className="mt-1 hidden font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/80 lg:block">
                Catalog system
              </span>
            </span>
          </Link>

          <div className="hidden items-center gap-1 md:flex">
            {links.map(({ to, label }) => (
              <DesktopLink
                key={to}
                to={to}
                label={label}
                active={isActive(to)}
                count={countFor(to)}
              />
            ))}
          </div>

          <AuthControls />
        </nav>
      </header>

      {/* Phones get a thumb friendly tab bar instead of a crowded header */}
      <nav
        aria-label="Sections"
        className="glass-strong fixed inset-x-0 bottom-0 z-40 flex rounded-none border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {links.map(({ to, label, icon }) => (
          <TabLink
            key={to}
            to={to}
            label={label}
            icon={icon}
            active={isActive(to)}
            count={countFor(to)}
          />
        ))}
      </nav>
    </>
  )
}
