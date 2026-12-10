import {
  CLOSING_TIME,
  MAX_DAYS_AHEAD,
  OPENING_TIME,
  formatLocalDate,
  toMinutes,
} from './booking'

export const SLOT_MINUTES = 30
// A click suggests a one hour session, which is what most patrons book
export const SUGGESTED_SLOTS = 2

const pad = (value) => String(value).padStart(2, '0')

export function minutesToTime(total) {
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

// YYYY-MM-DD to a local midnight Date. new Date('YYYY-MM-DD') would read it as UTC
export function parseLocalDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(value, amount) {
  const date = parseLocalDate(value)
  date.setDate(date.getDate() + amount)
  return formatLocalDate(date)
}

// The Monday of the week that holds the given day
export function mondayOf(value) {
  const date = parseLocalDate(value)
  const sinceMonday = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - sinceMonday)
  return formatLocalDate(date)
}

export function getWeekDays(weekStart) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
}

// The half hour rows between opening and closing: [{ start: '08:00', end: '08:30' }, ...]
export function getRows() {
  const rows = []
  const close = toMinutes(CLOSING_TIME)
  for (let at = toMinutes(OPENING_TIME); at + SLOT_MINUTES <= close; at += SLOT_MINUTES) {
    rows.push({ start: minutesToTime(at), end: minutesToTime(at + SLOT_MINUTES) })
  }
  return rows
}

// Classifies every half hour of one day as open, booked, past or beyond the booking window.
// A half hour that any booked range touches counts as booked, so the grid never
// offers a slot the server would refuse
export function buildDay({ date, slots, now }) {
  const today = formatLocalDate(now)
  const lastDay = addDays(today, MAX_DAYS_AHEAD)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const booked = slots
    .filter((slot) => slot.date === date)
    .map((slot) => ({ start: toMinutes(slot.startTime), end: toMinutes(slot.endTime) }))

  return getRows().map((row) => {
    const start = toMinutes(row.start)
    const end = toMinutes(row.end)
    let state = 'open'
    if (date < today || (date === today && start < nowMinutes)) state = 'past'
    else if (date > lastDay) state = 'unavailable'
    else if (booked.some((range) => range.start < end && range.end > start)) state = 'booked'
    return { ...row, state }
  })
}

// Turns a click on an open half hour into a range to pre-fill. It grows to an hour
// while the next half hour is also open, so the suggestion never overlaps a booking
export function suggestRange(dayCells, index) {
  let last = index
  while (last + 1 < dayCells.length && last - index + 1 < SUGGESTED_SLOTS) {
    if (dayCells[last + 1].state !== 'open') break
    last += 1
  }
  return { startTime: dayCells[index].start, endTime: dayCells[last].end }
}

export function isSelected(cell, date, selection) {
  return (
    Boolean(selection?.startTime) &&
    selection.date === date &&
    cell.start >= selection.startTime &&
    cell.end <= selection.endTime
  )
}

const SHORT = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })

export function formatWeekRange(weekStart) {
  const start = parseLocalDate(weekStart)
  const end = parseLocalDate(addDays(weekStart, 6))
  const year = end.getFullYear()
  return `${SHORT.format(start)} to ${SHORT.format(end)} ${year}`
}
