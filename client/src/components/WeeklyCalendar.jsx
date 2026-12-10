import { AlertCircle, CalendarRange, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { MAX_DAYS_AHEAD, formatLocalDate } from '../lib/booking'
import {
  addDays,
  buildDay,
  formatWeekRange,
  getRows,
  getWeekDays,
  isSelected,
  mondayOf,
  parseLocalDate,
  suggestRange,
} from '../lib/calendar'

const CELL_STYLES = {
  open: 'border-emerald-500/35 bg-emerald-500/15 hover:border-emerald-300/70 hover:bg-emerald-400/30',
  selected: 'border-cyan-300 bg-cyan-400/35 shadow-[0_0_0_1px_rgb(103_232_249/0.7)]',
  booked:
    'border-rose-500/25 bg-[repeating-linear-gradient(135deg,rgb(244_63_94/0.28)_0_4px,rgb(15_23_42/0.4)_4px_8px)]',
  muted: 'border-slate-800/60 bg-slate-900/40 opacity-45',
}

const LEGEND = [
  ['Open', 'border-emerald-400/60 bg-emerald-500/30'],
  ['Booked', CELL_STYLES.booked],
  ['Your pick', CELL_STYLES.selected],
  ['Unavailable', 'border-slate-600 bg-slate-800/70'],
]

const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'short' })
const LONG = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' })

function describeCell(date, cell) {
  const when = `${LONG.format(parseLocalDate(date))}, ${cell.start} to ${cell.end}`
  if (cell.state === 'open') return `${when}, open. Select to fill the booking form`
  if (cell.state === 'booked') return `${when}, booked`
  return `${when}, not available`
}

// Seven day grid of half hour cells for one room. Presentational: the page owns the
// data, the chosen week and what a click does, so the calendar and the form stay in step
export default function WeeklyCalendar({
  space,
  weekStart,
  availability,
  selection,
  onWeekChange,
  onPick,
  now = new Date(),
}) {
  const today = formatLocalDate(now)
  const thisWeek = mondayOf(today)
  const lastWeek = mondayOf(addDays(today, MAX_DAYS_AHEAD))
  const days = getWeekDays(weekStart)
  const rows = getRows()

  const { data, loading, error, reload } = availability
  // Old data from another room or week must never look current
  const fresh = data && data.spaceId === space?.id && data.weekStart === weekStart
  const waiting = Boolean(space) && !fresh && !error
  const columns = days.map((date) => buildDay({ date, slots: fresh ? data.slots : [], now }))
  const bookedCount = fresh ? data.slots.length : 0

  return (
    <section
      aria-labelledby="calendar-heading"
      data-testid="weekly-calendar"
      className="glass-strong space-y-5 rounded-3xl p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 id="calendar-heading" className="flex items-center gap-2 text-2xl font-semibold">
            <CalendarRange className="size-6 text-cyan-300" aria-hidden="true" />
            Weekly availability
          </h2>
          <p className="text-sm text-slate-400" aria-live="polite">
            {space ? (
              <>
                <span className="font-semibold text-slate-200">{space.name}</span>
                {', '}
                {formatWeekRange(weekStart)}
                {fresh &&
                  `. ${bookedCount === 0 ? 'Nothing booked yet' : `${bookedCount} ${bookedCount === 1 ? 'booking' : 'bookings'} this week`}`}
              </>
            ) : (
              'Pick a study space to see which times are free.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Choose a week">
          <button
            type="button"
            onClick={() => onWeekChange(addDays(weekStart, -7))}
            disabled={weekStart <= thisWeek}
            aria-label="Previous week"
            className="press grid size-10 place-items-center rounded-xl border border-slate-800 bg-slate-900/60 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-100 disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onWeekChange(thisWeek)}
            disabled={weekStart === thisWeek}
            className="press h-10 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 text-sm font-semibold text-slate-300 hover:border-cyan-500/40 hover:text-cyan-100 disabled:pointer-events-none disabled:opacity-40"
          >
            This week
          </button>
          <button
            type="button"
            onClick={() => onWeekChange(addDays(weekStart, 7))}
            disabled={weekStart >= lastWeek}
            aria-label="Next week"
            className="press grid size-10 place-items-center rounded-xl border border-slate-800 bg-slate-900/60 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-100 disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400" aria-label="Legend">
        {LEGEND.map(([label, style]) => (
          <li key={label} className="flex items-center gap-2">
            <span className={`size-3.5 rounded border ${style}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4" aria-hidden="true" />
            The weekly availability did not load.
          </span>
          <button
            type="button"
            onClick={reload}
            className="press inline-flex items-center gap-1.5 font-semibold text-rose-100 hover:text-white"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {!space ? (
        <div className="glass-inset grid min-h-40 place-items-center rounded-2xl p-6 text-center text-sm text-slate-500">
          Choose a study space in the form above and its week appears here.
        </div>
      ) : (
        <div className="relative" aria-busy={waiting || loading}>
          {(waiting || loading) && (
            <p className="absolute right-1 -top-7 flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Updating
            </p>
          )}
          <div
            role="grid"
            aria-label={`${space.name} availability, ${formatWeekRange(weekStart)}`}
            className={`grid grid-cols-[2.5rem_repeat(7,minmax(0,1fr))] gap-x-0.5 gap-y-0.5 transition-opacity sm:grid-cols-[3rem_repeat(7,minmax(0,1fr))] sm:gap-x-1 ${
              waiting ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <div role="row" className="contents">
              <div role="columnheader" className="sr-only">
                Time
              </div>
              <div aria-hidden="true" />
              {days.map((date) => {
                const parsed = parseLocalDate(date)
                const isToday = date === today
                return (
                  <div
                    key={date}
                    role="columnheader"
                    aria-label={LONG.format(parsed)}
                    className={`pb-1.5 text-center leading-tight ${isToday ? 'text-cyan-300' : 'text-slate-400'}`}
                  >
                    <span className="block text-[10px] font-semibold uppercase tracking-wider sm:text-xs">
                      {WEEKDAY.format(parsed)}
                    </span>
                    <span className="block font-mono text-sm font-semibold sm:text-base">
                      {parsed.getDate()}
                    </span>
                  </div>
                )
              })}
            </div>

            {rows.map((row, rowIndex) => (
              <div key={row.start} role="row" className="contents">
                <div
                  role="rowheader"
                  className="-mt-1.5 pr-1 text-right font-mono text-[10px] text-slate-500 sm:text-xs"
                >
                  {row.start.endsWith(':00') ? row.start : <span className="sr-only">{row.start}</span>}
                </div>
                {days.map((date, dayIndex) => {
                  const cell = columns[dayIndex][rowIndex]
                  const picked = cell.state === 'open' && isSelected(cell, date, selection)
                  const style =
                    cell.state === 'booked'
                      ? CELL_STYLES.booked
                      : picked
                        ? CELL_STYLES.selected
                        : cell.state === 'open'
                          ? CELL_STYLES.open
                          : CELL_STYLES.muted
                  return (
                    <div key={date} role="gridcell" className="min-w-0">
                      {cell.state === 'open' ? (
                        <button
                          type="button"
                          data-state={picked ? 'selected' : 'open'}
                          aria-label={describeCell(date, cell)}
                          aria-pressed={picked}
                          onClick={() =>
                            onPick({ date, ...suggestRange(columns[dayIndex], rowIndex) })
                          }
                          className={`press block h-8 w-full rounded border sm:h-7 ${style}`}
                        />
                      ) : (
                        <div
                          data-state={cell.state}
                          role="img"
                          aria-label={describeCell(date, cell)}
                          className={`h-8 w-full rounded border sm:h-7 ${style}`}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
