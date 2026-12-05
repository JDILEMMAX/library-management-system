export const OPENING_TIME = '08:00'
export const CLOSING_TIME = '20:00'
export const MIN_MINUTES = 30
export const MAX_MINUTES = 240
export const MAX_DAYS_AHEAD = 60

// Hardcoded until the spaces API ships next week
export const SPACES = [
  { id: 1, name: 'Room A', kind: 'Quiet study room', seats: 4, floor: 'Ground floor', features: ['Whiteboard', 'Power outlets'] },
  { id: 2, name: 'Room B', kind: 'Group study room', seats: 6, floor: 'Ground floor', features: ['Display screen', 'Whiteboard'] },
  { id: 3, name: 'Collaboration Pod', kind: 'Open pod', seats: 8, floor: 'First floor', features: ['Display screen', 'Movable seating'] },
  { id: 4, name: 'Silent Carrel', kind: 'Single desk', seats: 1, floor: 'Second floor', features: ['Silent zone', 'Desk lamp'] },
  { id: 5, name: 'Media Lab', kind: 'Recording suite', seats: 5, floor: 'Second floor', features: ['Acoustic panels', 'Podcast kit'] },
]

const pad = (value) => String(value).padStart(2, '0')

// Local calendar date as YYYY-MM-DD. toISOString would shift the day for most time zones
export function formatLocalDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function toMinutes(time) {
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null
}

export function formatDuration(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} min`
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`
}

// Minutes between start and end. Null while the range is incomplete or inverted
export function getDuration(form) {
  const start = toMinutes(form.startTime)
  const end = toMinutes(form.endTime)
  return start !== null && end !== null && end > start ? end - start : null
}

// Returns a field to message map. An empty object means the request is valid
export function validateBooking(form, now = new Date()) {
  const errors = {}
  const today = formatLocalDate(now)

  if (!SPACES.some((space) => String(space.id) === form.spaceId)) {
    errors.spaceId = 'Choose a study space'
  }

  if (!form.date) {
    errors.date = 'Pick a date'
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || Number.isNaN(Date.parse(form.date))) {
    errors.date = 'Enter a valid date'
  } else if (form.date < today) {
    errors.date = 'The date cannot be in the past'
  } else {
    const limit = new Date(now)
    limit.setDate(limit.getDate() + MAX_DAYS_AHEAD)
    if (form.date > formatLocalDate(limit)) {
      errors.date = `Bookings open up to ${MAX_DAYS_AHEAD} days ahead`
    }
  }

  const open = toMinutes(OPENING_TIME)
  const close = toMinutes(CLOSING_TIME)
  const start = toMinutes(form.startTime)
  const end = toMinutes(form.endTime)

  if (!form.startTime) {
    errors.startTime = 'Pick a start time'
  } else if (start === null) {
    errors.startTime = 'Enter a valid time'
  } else if (start < open || start >= close) {
    errors.startTime = `We are open ${OPENING_TIME} to ${CLOSING_TIME}`
  } else if (
    !errors.date &&
    form.date === today &&
    start < now.getHours() * 60 + now.getMinutes()
  ) {
    errors.startTime = 'That start time has already passed today'
  }

  if (!form.endTime) {
    errors.endTime = 'Pick an end time'
  } else if (end === null) {
    errors.endTime = 'Enter a valid time'
  } else if (end > close) {
    errors.endTime = `We close at ${CLOSING_TIME}`
  } else if (start !== null && end <= start) {
    errors.endTime = 'End time must be after the start time'
  } else if (start !== null && end - start < MIN_MINUTES) {
    errors.endTime = `Book at least ${MIN_MINUTES} minutes`
  } else if (start !== null && end - start > MAX_MINUTES) {
    errors.endTime = `Bookings are limited to ${MAX_MINUTES / 60} hours`
  }

  return errors
}
