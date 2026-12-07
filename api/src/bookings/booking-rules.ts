export const OPENING_TIME = '08:00';
export const CLOSING_TIME = '20:00';
export const MIN_MINUTES = 30;
export const MAX_MINUTES = 240;
export const MAX_DAYS_AHEAD = 60;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function toMinutes(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** True for a real calendar day such as 2026-12-06, false for 2026-02-30. */
export function isCalendarDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
  );
}

const dayOf = (instant: Date) => instant.toISOString().slice(0, 10);

/**
 * The library's time zone is not configured, so a date counts as past only once
 * it has ended everywhere on Earth (UTC-12 is the last zone to leave a day).
 * That never rejects a patron's "today" and still blocks genuinely old dates.
 */
export function isPastDate(date: string, now: Date): boolean {
  return date < dayOf(new Date(now.getTime() - 12 * HOUR_MS));
}

export function isTooFarAhead(date: string, now: Date): boolean {
  return date > dayOf(new Date(now.getTime() + MAX_DAYS_AHEAD * DAY_MS + 14 * HOUR_MS));
}

export interface BookingWindow {
  date: string;
  startTime: string;
  endTime: string;
}

/** Returns the first problem with a requested window or null when it is acceptable. */
export function validateBookingWindow(
  window: BookingWindow,
  now: Date,
): string | null {
  if (!isCalendarDate(window.date)) return 'date must be a real calendar date';
  if (isPastDate(window.date, now)) return 'The date cannot be in the past';
  if (isTooFarAhead(window.date, now)) {
    return `Bookings open up to ${MAX_DAYS_AHEAD} days ahead`;
  }

  const start = toMinutes(window.startTime);
  const end = toMinutes(window.endTime);
  const open = toMinutes(OPENING_TIME) as number;
  const close = toMinutes(CLOSING_TIME) as number;

  if (start === null || end === null) return 'Times must use the HH:MM format';
  if (start < open || start >= close) {
    return `The library is open ${OPENING_TIME} to ${CLOSING_TIME}`;
  }
  if (end > close) return `The library closes at ${CLOSING_TIME}`;
  if (end <= start) return 'End time must be after the start time';
  if (end - start < MIN_MINUTES) return `Book at least ${MIN_MINUTES} minutes`;
  if (end - start > MAX_MINUTES) {
    return `Bookings are limited to ${MAX_MINUTES / 60} hours`;
  }
  return null;
}
