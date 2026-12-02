import { useMemo } from 'react';
import { useLocale } from '../../context/LocaleContext';
import { daysUntil, type PetHealthOverviewDto } from '../../services/pet-health-records';
import { recordSubject } from '../../components/health/recordSubject';
import { useHealthOverview } from './useHealthOverview';

export type HealthSummary = {
  /** The soonest open due item across the pets (overdue ones come first). */
  next: { petName: string; subject: string; nextDueOn: string; state: number; days: number } | null;
  overdue: number;
  dueSoon: number;
  /** The overview's business date, for wording "in {n} days". */
  today: string;
};

type TEnum = (enumName: any, value: number | null | undefined, fallback?: string) => string;

/**
 * The overview reduced to one line's worth for the Community hub: the next due item and how many
 * are overdue or due soon. A pet adopted out (reminders off for it) is left out.
 */
export function summarizeHealth(overview: PetHealthOverviewDto, tEnum: TEnum): HealthSummary {
  const pets = overview.pets.filter((pet) => !pet.adoptedAt);
  const candidates = pets
    .filter((pet) => pet.nextDue?.nextDueOn)
    .map((pet) => ({ pet, due: pet.nextDue! }))
    .sort((a, b) =>
      a.due.nextDueOn! < b.due.nextDueOn!
        ? -1
        : a.due.nextDueOn! > b.due.nextDueOn!
          ? 1
          : a.due.id - b.due.id
    );
  const first = candidates[0];
  return {
    next: first
      ? {
          petName: first.pet.petName,
          subject: recordSubject(tEnum, first.due),
          nextDueOn: first.due.nextDueOn!,
          state: first.due.dueState,
          days: daysUntil(first.due.nextDueOn!, overview.today),
        }
      : null,
    overdue: pets.reduce((sum, pet) => sum + pet.overdueCount, 0),
    dueSoon: pets.reduce((sum, pet) => sum + pet.dueSoonCount, 0),
    today: overview.today,
  };
}

/** The hub's health line, from the same cached overview the health screens read. */
export function useHealthSummary(enabled = true): HealthSummary | null {
  const { tEnum } = useLocale();
  const overview = useHealthOverview(enabled);
  return useMemo(
    () => (overview.data ? summarizeHealth(overview.data, tEnum) : null),
    [overview.data, tEnum]
  );
}
