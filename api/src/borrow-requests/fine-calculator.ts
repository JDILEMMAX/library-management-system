export const DEFAULT_FINE_RATE_PER_DAY = 10;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Overdue fine for one loan. A pure function: the same inputs always give the
 * same result and nothing outside the arguments is read or changed.
 *
 * Every started day past the due date is charged in full, so a book returned
 * one minute late costs one day. On time and early returns cost nothing.
 */
export function calculateFine(
  dueDate: Date,
  returnDate: Date,
  ratePerDay = DEFAULT_FINE_RATE_PER_DAY,
): number {
  const due = dueDate.getTime();
  const returned = returnDate.getTime();
  if (Number.isNaN(due) || Number.isNaN(returned)) {
    throw new RangeError('calculateFine needs valid dates');
  }
  if (!Number.isFinite(ratePerDay) || ratePerDay < 0) {
    throw new RangeError('ratePerDay must be a non-negative number');
  }

  const daysLate = Math.max(0, Math.ceil((returned - due) / MS_PER_DAY));
  return daysLate * ratePerDay;
}
