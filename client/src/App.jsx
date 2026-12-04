import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Library } from 'lucide-react'
import BookDetail from './pages/BookDetail'
import HomePage from './pages/HomePage'
import NotFound from './pages/NotFound'

function Navbar() {
  const { pathname } = useLocation()
  // The catalog stays highlighted while browsing a single book
  const catalogActive = pathname === '/' || pathname.startsWith('/books/')

  return (
    <header className="glass-strong sticky top-0 z-40 rounded-none border-x-0 border-t-0">
      <nav
        aria-label="Primary"
        className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
      >
        <Link to="/" className="group flex items-center gap-3" aria-label="Obsidian Library home">
          <span className="relative grid size-10 place-items-center rounded-xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/25 to-emerald-500/20 shadow-glow-cyan transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
            <Library className="size-5 text-cyan-200" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-lg font-semibold tracking-tight text-slate-50">
              Obsidian Library
            </span>
            <span className="mt-1 hidden font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/80 sm:block">
              Catalog system
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-1">
          <NavLink
            to="/"
            end
            className={`press relative rounded-lg px-4 py-2 text-sm font-semibold ${
              catalogActive
                ? 'text-cyan-100'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Catalog
            <span
              className={`absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 shadow-[0_0_10px_rgb(34_211_238)] transition-all duration-300 ${
                catalogActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
              }`}
            />
          </NavLink>
        </div>
      </nav>
    </header>
  )
}

export default function App() {
  const location = useLocation()

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-cyan-500 focus:px-4 focus:py-2 focus:font-semibold focus:text-slate-950"
      >
        Skip to content
      </a>
      <Navbar />
      <main
        id="main"
        className="mx-auto w-full max-w-7xl flex-1 px-4 pb-20 pt-8 sm:px-6 sm:pt-12 lg:px-8"
      >
        {/* Keyed by path so every route change replays the entrance transition */}
        <div key={location.pathname} className="animate-route-in">
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
            <Route path="/books/:id" element={<BookDetail />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </main>
      <footer className="border-t border-slate-800/70 py-6 text-center text-xs text-slate-500">
        Obsidian Library - Power Learn Project
      </footer>
    </div>
  )
}
