/**
 * The booking wall clock: the date and time in Belgrade, the business's time zone.
 *
 * Booking times are naive wall-clock values (`parseBookingDate` in services/bookings.ts): the
 * digits mean Belgrade time, and the app holds them as device-local `Date`s with those digits.
 * Comparing them with `Date.now()` is right only on a device in Belgrade's zone; anywhere else the
 * booking form offered slots that had already started, an ASAP deadline was hours off, and the
 * server refused what the app allowed (backend review 2026-12-16, T16). The server compares with
 * the same clock (`IBookingWallClock`).
 *
 * `wallClockNow()` is Belgrade's present as such a `Date`, so it compares with a booking time the
 * way the server does. The zone's rule is spelled out (the EU's: UTC+1, and UTC+2 from 01:00 UTC
 * on the last Sunday of March to 01:00 UTC on the last Sunday of October) rather than read from
 * `Intl`, whose time-zone support differs between JavaScript engines on phones.
 */

const MINUTE_MS = 60_000;

/** When summer time starts or ends in a year: 01:00 UTC on the last Sunday of the month. */
function lastSundayAtOneUtc(year: number, month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0, 1));
  lastDay.setUTCDate(lastDay.getUTCDate() - lastDay.getUTCDay());
  return lastDay.getTime();
}

/** Belgrade's offset from UTC at an instant, in minutes: 60 in winter, 120 in summer. */
export function belgradeOffsetMinutes(utcMs: number): number {
  const year = new Date(utcMs).getUTCFullYear();
  const summer = utcMs >= lastSundayAtOneUtc(year, 2) && utcMs < lastSundayAtOneUtc(year, 9);
  return summer ? 120 : 60;
}

/** A device-local `Date` carrying the given wall-clock digits. */
function localFromFields(shifted: Date): Date {
  return new Date(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    shifted.getUTCHours(),
    shifted.getUTCMinutes(),
    shifted.getUTCSeconds(),
    shifted.getUTCMilliseconds()
  );
}

/** Now on the booking wall clock, comparable with `parseBookingDate`. */
export function wallClockNow(at: number = Date.now()): Date {
  return localFromFields(new Date(at + belgradeOffsetMinutes(at) * MINUTE_MS));
}

export function wallClockNowMs(at: number = Date.now()): number {
  return wallClockNow(at).getTime();
}

/** Today on the booking wall clock, at midnight. */
export function wallClockToday(at: number = Date.now()): Date {
  const now = wallClockNow(at);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * A wall-clock time moved by whole minutes, on the digits: 23:30 plus two hours is 01:30 the next
 * day whatever happens to the device's clock that night. Adding milliseconds instead moved a
 * booking's end by an hour when the device's own zone changed its clocks in between.
 */
export function addWallMinutes(time: Date, minutes: number): Date {
  const asUtc = Date.UTC(
    time.getFullYear(),
    time.getMonth(),
    time.getDate(),
    time.getHours(),
    time.getMinutes(),
    time.getSeconds(),
    time.getMilliseconds()
  );
  return localFromFields(new Date(asUtc + minutes * MINUTE_MS));
}
