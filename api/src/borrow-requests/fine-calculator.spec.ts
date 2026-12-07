import { calculateFine } from './fine-calculator';

const HOUR = 60 * 60 * 1000;

describe('calculateFine', () => {
  const due = new Date('2026-01-10T12:00:00.000Z');

  it('returns 0 when returned exactly on the due date', () => {
    expect(calculateFine(due, new Date('2026-01-10T12:00:00.000Z'))).toBe(0);
  });

  it('returns 0 when returned before the due date', () => {
    expect(calculateFine(due, new Date('2026-01-05T09:30:00.000Z'))).toBe(0);
  });

  it('returns 0 when returned long before the due date', () => {
    expect(calculateFine(due, new Date('2025-06-01T00:00:00.000Z'))).toBe(0);
  });

  it('charges for each full day late', () => {
    expect(calculateFine(due, new Date('2026-01-13T12:00:00.000Z'))).toBe(30);
  });

  it('charges a whole day for a partial day late', () => {
    expect(calculateFine(due, new Date(due.getTime() + 1))).toBe(10);
    expect(calculateFine(due, new Date(due.getTime() + 25 * HOUR))).toBe(20);
  });

  it('charges exactly one day at 24 hours late', () => {
    expect(calculateFine(due, new Date(due.getTime() + 24 * HOUR))).toBe(10);
  });

  it('charges for a multi-week late return', () => {
    expect(calculateFine(due, new Date('2026-02-09T12:00:00.000Z'))).toBe(300);
  });

  it('uses a custom daily rate', () => {
    expect(calculateFine(due, new Date('2026-01-12T12:00:00.000Z'), 25)).toBe(
      50,
    );
  });

  it('returns 0 with a zero rate', () => {
    expect(calculateFine(due, new Date('2026-01-20T12:00:00.000Z'), 0)).toBe(0);
  });

  it('does not change the dates it receives', () => {
    const returned = new Date('2026-01-14T12:00:00.000Z');
    calculateFine(due, returned);
    expect(due.toISOString()).toBe('2026-01-10T12:00:00.000Z');
    expect(returned.toISOString()).toBe('2026-01-14T12:00:00.000Z');
  });

  it('rejects an invalid date', () => {
    expect(() => calculateFine(new Date('nope'), due)).toThrow(RangeError);
  });

  it('rejects a negative rate', () => {
    expect(() => calculateFine(due, due, -1)).toThrow(RangeError);
  });
});
