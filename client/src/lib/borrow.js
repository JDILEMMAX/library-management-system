import { formatDate } from './book'

export const FINE_PER_DAY = 10
const MS_PER_DAY = 24 * 60 * 60 * 1000

// Statuses where the patron still has a live request for the book
export const OPEN_STATUSES = ['REQUESTED', 'APPROVED', 'BORROWED', 'OVERDUE']

export const isOpen = (request) => OPEN_STATUSES.includes(request.status)

// Mirrors the server formula so the console can show what a late return would cost.
// The amount that is actually charged is always computed by the API
export function estimateFine(dueDate, now = new Date()) {
  if (!dueDate) return 0
  const late = Math.ceil((now.getTime() - new Date(dueDate).getTime()) / MS_PER_DAY)
  return Math.max(0, late) * FINE_PER_DAY
}

export const formatFine = (amount) => Number(amount).toFixed(2)

export function describeDue(request) {
  if (request.status === 'RETURNED') {
    return request.returnDate ? `Returned ${formatDate(request.returnDate)}` : 'Returned'
  }
  if (request.dueDate) return `Due ${formatDate(request.dueDate)}`
  return ''
}
