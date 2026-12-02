import { summarizeHealth } from '../screens/health-records-screen/useHealthSummary';
import { PetHealthDueState, type PetHealthOverviewDto } from '../services/pet-health-records';

/** The hub's health line: the next due item across the pets, and the counts. */

const tEnum = (_n: string, v: number | null | undefined) => `type#${v}`;

const brief = (id: number, nextDueOn: string, dueState: number, title?: string) => ({
  id,
  type: 2,
  title,
  occurredOn: '2026-01-01',
  nextDueOn,
  dueState,
});

const overview = (pets: Partial<PetHealthOverviewDto['pets'][number]>[]): PetHealthOverviewDto => ({
  today: '2026-12-02',
  dueSoonDays: 7,
  pets: pets.map((p, i) => ({
    petId: i + 1,
    petName: `Pet ${i + 1}`,
    recordCount: 1,
    openDueCount: 1,
    overdueCount: 0,
    dueSoonCount: 0,
    ...p,
  })),
});

describe('summarizeHealth', () => {
  it('picks the soonest due item across the pets and adds up the counts', () => {
    const summary = summarizeHealth(
      overview([
        {
          petName: 'Bela',
          nextDue: brief(1, '2026-12-20', PetHealthDueState.Upcoming, 'Rabies'),
          dueSoonCount: 0,
        },
        {
          petName: 'Mica',
          nextDue: brief(2, '2026-12-05', PetHealthDueState.DueSoon, 'Worms'),
          dueSoonCount: 1,
        },
        {
          petName: 'Coko',
          nextDue: brief(3, '2026-11-30', PetHealthDueState.Overdue, 'Fleas'),
          overdueCount: 2,
        },
      ]),
      tEnum
    );
    expect(summary.next).toEqual({
      petName: 'Coko',
      subject: 'Fleas',
      nextDueOn: '2026-11-30',
      state: PetHealthDueState.Overdue,
      days: -2,
    });
    expect(summary.overdue).toBe(2);
    expect(summary.dueSoon).toBe(1);
  });

  it('leaves out a pet adopted out, whose reminders are off', () => {
    const summary = summarizeHealth(
      overview([
        {
          petName: 'Coko',
          adoptedAt: '2026-11-01T10:00:00Z',
          nextDue: brief(3, '2026-11-30', PetHealthDueState.Overdue),
          overdueCount: 1,
        },
        { petName: 'Bela', nextDue: brief(1, '2026-12-20', PetHealthDueState.Upcoming, 'Rabies') },
      ]),
      tEnum
    );
    expect(summary.next?.petName).toBe('Bela');
    expect(summary.overdue).toBe(0);
  });

  it('has no next item when nothing is due', () => {
    expect(summarizeHealth(overview([{ nextDue: null }]), tEnum).next).toBeNull();
  });
});
