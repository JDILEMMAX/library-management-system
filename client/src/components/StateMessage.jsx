const TONES = {
  error: {
    ring: 'border-rose-500/25',
    glow: 'bg-rose-500/20',
    icon: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
  empty: {
    ring: 'border-cyan-500/20',
    glow: 'bg-cyan-500/15',
    icon: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  },
}

// Shared panel for the error and empty states
export default function StateMessage({
  tone = 'empty',
  icon: Icon,
  title,
  description,
  actions = [],
  role,
}) {
  const styles = TONES[tone]

  return (
    <div
      role={role}
      className={`glass relative mx-auto flex max-w-xl flex-col items-center overflow-hidden rounded-3xl px-6 py-14 text-center animate-fade-up ${styles.ring}`}
    >
      <div
        className={`pointer-events-none absolute -top-16 size-48 rounded-full blur-3xl ${styles.glow}`}
      />
      <div
        className={`relative mb-5 grid size-16 place-items-center rounded-2xl border ${styles.icon}`}
      >
        <Icon className="size-7" strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h2 className="relative text-2xl font-semibold">{title}</h2>
      <p className="relative mt-2 max-w-md text-sm leading-relaxed text-slate-400">
        {description}
      </p>
      {actions.length > 0 && (
        <div className="relative mt-7 flex flex-wrap justify-center gap-3">
          {actions.map(({ label, onClick, icon: ActionIcon, primary }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`press inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                primary
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 hover:shadow-glow-cyan'
                  : 'border border-slate-700 bg-slate-800/60 text-slate-200 hover:border-slate-600 hover:bg-slate-800'
              }`}
            >
              {ActionIcon && <ActionIcon className="size-4" aria-hidden="true" />}
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
