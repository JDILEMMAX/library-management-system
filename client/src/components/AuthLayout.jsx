import { BookMarked, CalendarClock, ShieldCheck } from 'lucide-react'

const PERKS = [
  {
    icon: BookMarked,
    title: 'Keep your reading list',
    text: 'Books saved as a guest merge into your account the moment you log in.',
  },
  {
    icon: CalendarClock,
    title: 'Reserve a study space',
    text: 'Pick a room, a day and a time slot in a few taps.',
  },
  {
    icon: ShieldCheck,
    title: 'Protected by JWT',
    text: 'Your session token lives on this device and is checked by the API on every request.',
  },
]

// Two column shell for the login and register pages: pitch on the left, form on the right
export default function AuthLayout({ eyebrow, title, subtitle, children, footer }) {
  return (
    <div className="mx-auto grid max-w-5xl items-center gap-10 lg:min-h-[32rem] lg:grid-cols-[1fr_26rem] lg:gap-16">
      <aside className="hidden space-y-8 lg:block">
        <div className="space-y-4">
          <p className="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 animate-pulse-dot rounded-full bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153)]" />
            Members area
          </p>
          <h2 className="text-5xl font-semibold leading-[1.05]">
            Your shelf, <span className="text-gradient">wherever you read</span>
          </h2>
        </div>
        <ul className="space-y-5">
          {PERKS.map(({ icon: Icon, title: perkTitle, text }) => (
            <li key={perkTitle} className="flex gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-slate-100">{perkTitle}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-400">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      <section className="glass-strong relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 size-48 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="relative space-y-6">
          <header className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-cyan-400/80">
              {eyebrow}
            </p>
            <h1 className="text-3xl font-semibold">{title}</h1>
            <p className="text-sm leading-relaxed text-slate-400">{subtitle}</p>
          </header>
          {children}
          <p className="border-t border-slate-800 pt-5 text-center text-sm text-slate-400">
            {footer}
          </p>
        </div>
      </section>
    </div>
  )
}
