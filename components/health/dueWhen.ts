import { daysUntil } from '../../services/pet-health-records';
import type { TranslationKey } from '../../i18n';

type TFn = (key: TranslationKey, params?: Record<string, string | number>) => string;
type TPluralFn = (
  n: number,
  keys: { one: TranslationKey; few: TranslationKey; many: TranslationKey },
  params?: Record<string, string | number>
) => string;

/**
 * When a due item falls, counted from the business date the overview gives ("in 3 days", "due
 * today", "overdue by 2 days"). Wording only: whether it is due soon or overdue is the API's
 * `dueState`, never worked out here.
 */
export function dueWhen(t: TFn, tPlural: TPluralFn, nextDueOn: string, today: string): string {
  const n = daysUntil(nextDueOn, today);
  if (n === 0) return t('health.dueToday');
  if (n > 0) {
    return tPlural(n, {
      one: 'health.dueInDaysOne',
      few: 'health.dueInDaysFew',
      many: 'health.dueInDays',
    });
  }
  return tPlural(-n, {
    one: 'health.overdueByDaysOne',
    few: 'health.overdueByDaysFew',
    many: 'health.overdueByDays',
  });
}
