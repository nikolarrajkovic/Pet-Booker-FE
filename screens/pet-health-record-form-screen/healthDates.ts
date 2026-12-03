import { formatDateOnly, parseDateOnly } from '../../services/date-only';

/**
 * Date arithmetic on the API's date-only strings ("YYYY-MM-DD"), on the local calendar.
 * Months and years clamp to the month's last day: 31 Jan + 1 month is 28 (or 29) Feb, never 3 Mar.
 */
export function addToDateOnly(
  value: string,
  { days = 0, months = 0, years = 0 }: { days?: number; months?: number; years?: number }
): string {
  const date = parseDateOnly(value);
  if (!date) return value;
  const targetMonth = date.getMonth() + months + years * 12;
  const firstOfTarget = new Date(date.getFullYear(), targetMonth, 1);
  const lastDay = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
  const moved = new Date(
    firstOfTarget.getFullYear(),
    firstOfTarget.getMonth(),
    Math.min(date.getDate(), lastDay) + days
  );
  return formatDateOnly(moved);
}

/** Today on this device's calendar, as "YYYY-MM-DD". */
export function todayDateOnly(now: Date = new Date()): string {
  return formatDateOnly(now);
}
