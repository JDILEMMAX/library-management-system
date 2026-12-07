import {
  isCalendarDate,
  isPastDate,
  toMinutes,
  validateBookingWindow,
} from './booking-rules';

const NOW = new Date('2026-12-10T10:00:00.000Z');

const window = (overrides: Partial<Record<string, string>> = {}) => ({
  date: '2026-12-12',
  startTime: '10:00',
  endTime: '11:00',
  ...overrides,
});

describe('booking rules', () => {
  describe('toMinutes', () => {
    it('parses valid times', () => {
      expect(toMinutes('00:00')).toBe(0);
      expect(toMinutes('09:30')).toBe(570);
      expect(toMinutes('23:59')).toBe(1439);
    });

    it('rejects malformed times', () => {
      expect(toMinutes('24:00')).toBeNull();
      expect(toMinutes('9:30')).toBeNull();
      expect(toMinutes('10:60')).toBeNull();
      expect(toMinutes('ten')).toBeNull();
    });
  });

  describe('isCalendarDate', () => {
    it('accepts real days and rejects impossible ones', () => {
      expect(isCalendarDate('2026-12-06')).toBe(true);
      expect(isCalendarDate('2028-02-29')).toBe(true);
      expect(isCalendarDate('2026-02-30')).toBe(false);
      expect(isCalendarDate('2026-13-01')).toBe(false);
      expect(isCalendarDate('06/12/2026')).toBe(false);
    });
  });

  describe('isPastDate', () => {
    it('never treats today as past', () => {
      expect(isPastDate('2026-12-10', NOW)).toBe(false);
    });

    it('allows yesterday while it is still running somewhere on Earth', () => {
      expect(isPastDate('2026-12-09', NOW)).toBe(false);
    });

    it('rejects a day that has ended everywhere', () => {
      expect(isPastDate('2026-12-08', NOW)).toBe(true);
    });
  });

  describe('validateBookingWindow', () => {
    it('accepts an ordinary booking', () => {
      expect(validateBookingWindow(window(), NOW)).toBeNull();
    });

    it('treats the full 08:00 to 20:00 day as too long but a 4 hour evening slot as fine', () => {
      expect(
        validateBookingWindow(window({ startTime: '08:00', endTime: '20:00' }), NOW),
      ).toBe('Bookings are limited to 4 hours');
      expect(
        validateBookingWindow(window({ startTime: '16:00', endTime: '20:00' }), NOW),
      ).toBeNull();
    });

    it('rejects an impossible calendar date', () => {
      expect(validateBookingWindow(window({ date: '2026-02-30' }), NOW)).toMatch(
        /calendar date/,
      );
    });

    it('rejects a past date', () => {
      expect(validateBookingWindow(window({ date: '2026-11-01' }), NOW)).toMatch(
        /past/,
      );
    });

    it('rejects a date more than 60 days ahead', () => {
      expect(validateBookingWindow(window({ date: '2027-03-01' }), NOW)).toMatch(
        /60 days/,
      );
    });

    it('rejects an end time that is not after the start', () => {
      expect(
        validateBookingWindow(window({ startTime: '15:00', endTime: '14:00' }), NOW),
      ).toMatch(/after the start/);
      expect(
        validateBookingWindow(window({ startTime: '15:00', endTime: '15:00' }), NOW),
      ).toMatch(/after the start/);
    });

    it('rejects a start before opening or at closing', () => {
      expect(validateBookingWindow(window({ startTime: '07:30' }), NOW)).toMatch(
        /open/,
      );
      expect(
        validateBookingWindow(window({ startTime: '20:00', endTime: '20:30' }), NOW),
      ).toMatch(/open/);
    });

    it('rejects an end after closing', () => {
      expect(
        validateBookingWindow(window({ startTime: '19:00', endTime: '20:30' }), NOW),
      ).toMatch(/closes/);
    });

    it('enforces the 30 minute minimum and 4 hour maximum', () => {
      expect(
        validateBookingWindow(window({ startTime: '10:00', endTime: '10:15' }), NOW),
      ).toMatch(/at least 30/);
      expect(
        validateBookingWindow(window({ startTime: '10:00', endTime: '14:30' }), NOW),
      ).toMatch(/4 hours/);
      expect(
        validateBookingWindow(window({ startTime: '10:00', endTime: '14:00' }), NOW),
      ).toBeNull();
    });

    it('rejects malformed times', () => {
      expect(validateBookingWindow(window({ startTime: '9am' }), NOW)).toMatch(
        /HH:MM/,
      );
    });
  });
});
