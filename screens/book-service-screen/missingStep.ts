import type { TranslationKey } from '../../i18n';

/** What the booking form still needs before Continue, and whether the price can be asked again. */
export type MissingStep = { key: TranslationKey; retry?: boolean } | null;

export type MissingStepInput = {
  canContinue: boolean;
  tooMany: boolean;
  optionChosen: boolean;
  hasStart: boolean;
  petCount: number;
  addressesProvided: boolean;
  quoteLoading: boolean;
  quoteFailed: boolean;
};

/**
 * Why Continue is greyed out, in the order the form asks. A disabled button with no reason left
 * people re-checking every section for the step they had not done; the price was the one step
 * with no reason at all, so Continue sat grey while the server priced the booking and stayed grey
 * when that failed (review 2026-12-16, T23). A failed price can be asked for again.
 */
export function missingStep(s: MissingStepInput): MissingStep {
  if (s.canContinue) return null;
  if (s.tooMany) return { key: 'bookService.tooManyAppointments' };
  if (!s.optionChosen) return { key: 'bookService.needDuration' };
  if (!s.hasStart) return { key: 'bookService.needTime' };
  if (s.petCount === 0) return { key: 'bookService.needPet' };
  if (!s.addressesProvided) return { key: 'bookService.needAddress' };
  if (s.quoteLoading) return { key: 'bookService.pricing' };
  if (s.quoteFailed) return { key: 'bookService.quoteFailed', retry: true };
  return null;
}
