/**
 * The health records service (backend docs/community/health-records.md §6.2): the published field
 * table, the day count used for wording, and the query the timeline sends.
 */

const mockApiPage = jest.fn(async (..._args: unknown[]) => ({
  items: [],
  totalItems: 0,
  totalPages: 0,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
}));
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiPage: (...args: unknown[]) => mockApiPage(...args),
}));

import {
  PetHealthRecordType,
  daysUntil,
  fieldsFor,
  getPetHealthRecordsPage,
} from '../services/pet-health-records';
import { resourceForPath } from '../services/cache';
import { recordSubject } from '../components/health/recordSubject';
import { recordFacts } from '../components/health/recordFacts';

const ENTRIES = [
  {
    value: PetHealthRecordType.Vaccination,
    name: 'Vaccination',
    requiredFields: ['productName'],
    allowedFields: ['productName', 'title', 'batchNumber', 'validUntil', 'nextDueOn'],
  },
  { value: PetHealthRecordType.Weight, name: 'Weight' },
];

describe('fieldsFor', () => {
  it('reads the required and allowed fields the API publishes for a kind', () => {
    const fields = fieldsFor(ENTRIES, PetHealthRecordType.Vaccination)!;
    expect([...fields.required]).toEqual(['productName']);
    expect(fields.allowed.has('batchNumber')).toBe(true);
    expect(fields.allowed.has('weightKg')).toBe(false);
  });

  it('is null while the table is missing, so the form shows everything and the API decides', () => {
    expect(fieldsFor(undefined, PetHealthRecordType.Vaccination)).toBeNull();
    expect(fieldsFor(ENTRIES, PetHealthRecordType.Weight)).toBeNull();
    expect(fieldsFor(ENTRIES, null)).toBeNull();
  });
});

describe('daysUntil', () => {
  it.each([
    ['2026-12-02', 0],
    ['2026-12-09', 7],
    ['2026-12-10', 8],
    ['2026-12-01', -1],
    ['2027-01-01', 30],
  ])('counts whole days to %s', (date, expected) => {
    expect(daysUntil(date, '2026-12-02')).toBe(expected);
  });
});

describe('the timeline query', () => {
  it('sends PascalCase names, the type and the order', async () => {
    await getPetHealthRecordsPage({ petId: 4, type: 2, sort: 'Newest', page: 3 });
    const query = (mockApiPage.mock.calls.at(-1)![1] as { query: Record<string, unknown> }).query;
    expect(query).toMatchObject({ PetId: 4, Type: 2, Sort: 'Newest', Page: 3, PerPage: 20 });
  });

  it('asks for open due items soonest first on the Due tab', async () => {
    await getPetHealthRecordsPage({ petId: 4, openDue: true, sort: 'DueSoonest', page: 1 });
    const query = (mockApiPage.mock.calls.at(-1)![1] as { query: Record<string, unknown> }).query;
    expect(query).toMatchObject({ OpenDue: true, Sort: 'DueSoonest' });
    // D25: no "due within" filter.
    expect(query).not.toHaveProperty('DueWithinDays');
  });
});

describe('the cache', () => {
  it('files every health path under pet-health-records', () => {
    expect(resourceForPath('/api/pet-health-records/5')).toBe('pet-health-records');
    expect(resourceForPath('/api/pet-health-records/overview')).toBe('pet-health-records');
    expect(resourceForPath('/api/pet-health-records')).toBe('pet-health-records');
  });
});

describe('how a record reads', () => {
  const tEnum = (_n: string, v: number | null | undefined, fallback?: string) =>
    v ? `type#${v}` : (fallback ?? '');

  it('names a record by its title, product, weight or kind', () => {
    expect(recordSubject(tEnum, { type: 2, title: 'Rabies', productName: 'Nobivac' })).toBe(
      'Rabies'
    );
    expect(recordSubject(tEnum, { type: 2, productName: 'Nobivac' })).toBe('Nobivac');
    expect(recordSubject(tEnum, { type: 10, weightKg: 12.5 })).toMatch(/^12[.,]5 kg$/);
    expect(recordSubject(tEnum, { type: 1 })).toBe('type#1');
  });

  it("lists a record's details labelled for its kind, without repeating the subject", () => {
    const facts = recordFacts({
      id: 1,
      petId: 4,
      petName: 'Bela',
      type: PetHealthRecordType.Vaccination,
      occurredOn: '2026-11-01',
      title: 'Rabies',
      productName: 'Nobivac',
      batchNumber: 'A12',
      clinic: ' Vet Centar ',
    });
    expect(facts.map((f) => [f.labelKey, f.value])).toEqual([
      ['health.productVaccination', 'Nobivac'],
      ['health.batchNumber', 'A12'],
      ['health.clinic', 'Vet Centar'],
    ]);
  });

  it('reads the due state from the record, never computing it', () => {
    // The DTO's dueState is what the app shows; nothing in the service derives it.
    const service = jest.requireActual('../services/pet-health-records');
    expect(Object.keys(service)).not.toContain('dueStateOf');
  });
});
