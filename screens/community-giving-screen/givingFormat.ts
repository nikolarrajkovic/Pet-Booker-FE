import { formatNumber } from '../../i18n/numbers';
import type { TranslationKey } from '../../i18n';

/** "5", "2,5": the owner's percentage in the reader's number format, without trailing zeros. */
export function formatPercent(percent: number | null | undefined): string {
  if (percent == null || !Number.isFinite(percent)) return '';
  return formatNumber(percent, { maximumFractionDigits: 2 });
}

/** The counted "{n} gifts" keys. */
export const GIFTS_COUNT: { one: TranslationKey; few: TranslationKey; many: TranslationKey } = {
  one: 'giving.giftsCountOne',
  few: 'giving.giftsCountFew',
  many: 'giving.giftsCount',
};
