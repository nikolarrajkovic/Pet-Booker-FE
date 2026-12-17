/**
 * The booking wall clock (services/wall-clock.ts): Belgrade's date and time, which booking times are
 * written in and the server compares them with. "Now" was the device's clock, so outside Serbia the
 * booking form offered slots that had started and ASAP deadlines were hours off; and end times were
 * start + milliseconds, an hour out across a clock change (backend review 2026-12-16, T16).
 */
import {
  addWallMinutes,
  belgradeOffsetMinutes,
  wallClockNow,
  wallClockToday,
} from '../services/wall-clock';

const utc = (iso: string) => Date.parse(iso);
const digits = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ` +
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('belgradeOffsetMinutes', () => {
  it('is an hour in winter and two in summer', () => {
    expect(belgradeOffsetMinutes(utc('2026-01-15T12:00:00Z'))).toBe(60);
    expect(belgradeOffsetMinutes(utc('2026-07-15T12:00:00Z'))).toBe(120);
  });

  it('changes at 01:00 UTC on the last Sunday of March and of October', () => {
    // 2026: 29 March and 25 October.
    expect(belgradeOffsetMinutes(utc('2026-03-29T00:59:59Z'))).toBe(60);
    expect(belgradeOffsetMinutes(utc('2026-03-29T01:00:00Z'))).toBe(120);
    expect(belgradeOffsetMinutes(utc('2026-10-25T00:59:59Z'))).toBe(120);
    expect(belgradeOffsetMinutes(utc('2026-10-25T01:00:00Z'))).toBe(60);
    // 2027: 28 March and 31 October.
    expect(belgradeOffsetMinutes(utc('2027-03-28T01:00:00Z'))).toBe(120);
    expect(belgradeOffsetMinutes(utc('2027-10-31T01:00:00Z'))).toBe(60);
  });
});

describe('wallClockNow', () => {
  it("reads Belgrade's time, whatever the device's zone", () => {
    expect(digits(wallClockNow(utc('2026-01-15T22:30:00Z')))).toBe('2026-01-15 23:30');
    expect(digits(wallClockNow(utc('2026-07-15T22:30:00Z')))).toBe('2026-07-16 00:30');
  });

  it('follows the spring change: 01:59 is followed by 03:00', () => {
    expect(digits(wallClockNow(utc('2026-03-29T00:59:00Z')))).toBe('2026-03-29 01:59');
    expect(digits(wallClockNow(utc('2026-03-29T01:00:00Z')))).toBe('2026-03-29 03:00');
  });

  it('follows the autumn change: 02:59 is followed by 02:00 again', () => {
    expect(digits(wallClockNow(utc('2026-10-25T00:59:00Z')))).toBe('2026-10-25 02:59');
    expect(digits(wallClockNow(utc('2026-10-25T01:00:00Z')))).toBe('2026-10-25 02:00');
  });

  it("gives Belgrade's day as today", () => {
    expect(digits(wallClockToday(utc('2026-07-15T22:30:00Z')))).toBe('2026-07-16 00:00');
  });
});

describe('addWallMinutes', () => {
  it('moves on the digits across midnight', () => {
    expect(digits(addWallMinutes(new Date(2026, 6, 15, 23, 30), 120))).toBe('2026-07-16 01:30');
  });

  it.each([
    ['the spring change', new Date(2026, 2, 28, 23, 0)],
    ['the autumn change', new Date(2026, 9, 24, 23, 0)],
  ])('keeps a night of eight hours eight hours across %s', (_label, start) => {
    // Start + milliseconds read the device's own clock change as part of the booking.
    const end = addWallMinutes(start, 8 * 60);
    expect(digits(end)).toBe(
      digits(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 7, 0))
    );
  });
});
