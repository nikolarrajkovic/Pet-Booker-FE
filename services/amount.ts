/**
 * Reads an amount the user typed: a price, a fee, a discount, a deposit. The one parser for every
 * money field (backend review 2026-12-16, T16). Each screen used to do its own `parseFloat`, which
 * stops at the first character it doesn't know: "1.200" in Adjust price became 1.2, and a lower
 * price applies at once.
 *
 * Amounts have at most two decimals, which makes the separators unambiguous:
 *  - spaces (and non-breaking spaces) are dropped: "12 500" → 12500;
 *  - with both a dot and a comma, the last one is the decimal mark: "1.200,50" and "1,200.50" →
 *    1200.5;
 *  - one separator followed by exactly three digits groups thousands: "1.200" and "1,200" → 1200
 *    ("0,500" is refused rather than guessed);
 *  - otherwise it is the decimal mark: "12,50" and "12.50" → 12.5;
 *  - repeated separators must group thousands: "1.234.567" → 1234567.
 * Anything else (a sign, letters, three decimals, a misplaced group) is null.
 */
export function parseAmount(text: string | null | undefined): number | null {
  if (text == null) return null;
  const value = text.replace(/[\s\u00A0\u202F]/g, '');
  if (!value || !/^[\d.,]+$/.test(value)) return null;

  const hasDot = value.includes('.');
  const hasComma = value.includes(',');
  let integer = value;
  let fraction = '';

  if (hasDot && hasComma) {
    const decimal = value.lastIndexOf('.') > value.lastIndexOf(',') ? '.' : ',';
    const group = decimal === '.' ? ',' : '.';
    const at = value.lastIndexOf(decimal);
    const head = value.slice(0, at);
    fraction = value.slice(at + 1);
    if (head.includes(decimal) || fraction.includes(group) || !isGrouped(head, group)) return null;
    integer = head.split(group).join('');
  } else if (hasDot || hasComma) {
    const separator = hasDot ? '.' : ',';
    const parts = value.split(separator);
    if (parts.length > 2) {
      if (!isGrouped(value, separator)) return null;
      integer = parts.join('');
    } else if (parts[1].length === 3 && /^[1-9]\d{0,2}$/.test(parts[0])) {
      integer = parts[0] + parts[1];
    } else {
      [integer, fraction] = parts;
    }
  }

  if (!/^\d+$/.test(integer) || !/^\d{0,2}$/.test(fraction)) return null;
  const amount = Number(fraction ? `${integer}.${fraction}` : integer);
  return Number.isFinite(amount) ? amount : null;
}

// "1.234.567": a first group of one to three digits (not starting with 0), then groups of three.
function isGrouped(text: string, separator: string): boolean {
  const groups = text.split(separator);
  if (groups.length === 1) return /^\d+$/.test(text);
  return /^[1-9]\d{0,2}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g));
}
