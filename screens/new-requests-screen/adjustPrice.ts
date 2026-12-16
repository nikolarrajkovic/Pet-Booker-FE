import { parseAmount } from '../../services/amount';

/** What a press of "Save price" does, given what was typed and the request's current price. */
export type AdjustPriceStep =
  | { kind: 'invalid' }
  | { kind: 'confirmLower'; value: number }
  | { kind: 'apply'; value: number };

/**
 * A lower price applies at once, without the customer (a higher one waits for them). A typo, or
 * "1.200" read as 1.2, used to lower a request's price in one tap (backend review 2026-12-16,
 * T16). A lower price now needs a second press, for the same amount, after a warning.
 */
export function adjustPriceStep(
  input: string,
  currentPrice: number | null | undefined,
  confirmedLower: number | null
): AdjustPriceStep {
  const value = parseAmount(input);
  if (value == null || value < 0) return { kind: 'invalid' };
  if (currentPrice != null && value < currentPrice && confirmedLower !== value) {
    return { kind: 'confirmLower', value };
  }
  return { kind: 'apply', value };
}
