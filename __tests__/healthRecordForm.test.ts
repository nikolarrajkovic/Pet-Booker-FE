/**
 * The record form's rules (backend docs/community/health-records.md §4.3, §6.6): the checks it runs
 * before sending, the body it sends, the weight as typed, and the date arithmetic behind the quick
 * picks.
 */

const mockApiJson = jest.fn(async (..._args: unknown[]) => ({ id: 31 }));
const mockApiVoid = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiJson: (...args: unknown[]) => mockApiJson(...args),
  apiVoid: (...args: unknown[]) => mockApiVoid(...args),
}));
const mockInvalidate = jest.fn();
jest.mock('../services/cache', () => ({
  ...jest.requireActual('../services/cache'),
  invalidate: (...args: unknown[]) => mockInvalidate(...args),
}));

import {
  PetHealthRecordType,
  createPetHealthRecord,
  deletePetHealthRecord,
  parseWeight,
  toRecordBody,
  toRecordInput,
  updatePetHealthRecord,
  type HealthRecordField,
  type PetHealthRecordInput,
} from '../services/pet-health-records';
import { validateHealthRecord } from '../screens/pet-health-record-form-screen/healthRecordValidation';
import { addToDateOnly } from '../screens/pet-health-record-form-screen/healthDates';

const TODAY = '2026-12-03';

const input = (over: Partial<PetHealthRecordInput> = {}): PetHealthRecordInput => ({
  petId: 4,
  type: PetHealthRecordType.Vaccination,
  occurredOn: '2026-12-01',
  title: '',
  productName: 'Nobivac Rabies',
  batchNumber: '',
  validUntil: null,
  dosage: '',
  frequency: '',
  diagnosis: '',
  treatment: '',
  weightKg: '',
  endsOn: null,
  nextDueOn: null,
  clinic: '',
  vetName: '',
  notes: '',
  followUpOfRecordId: null,
  ...over,
});

const fields = (required: HealthRecordField[], allowed: HealthRecordField[]) => ({
  required: new Set(required),
  allowed: new Set([...required, ...allowed]),
});

const VACCINATION = fields(['productName'], ['title', 'batchNumber', 'validUntil', 'nextDueOn']);
const WEIGHT = fields(['weightKg'], []);
const MEDICATION = fields(['productName'], ['dosage', 'frequency', 'endsOn', 'nextDueOn']);
const VET_VISIT = fields(['title'], ['diagnosis', 'treatment', 'weightKg', 'nextDueOn']);

describe('validateHealthRecord', () => {
  it('passes a complete record', () => {
    expect(validateHealthRecord(input(), VACCINATION, TODAY)).toEqual({});
  });

  it('asks for the kind and the date first', () => {
    expect(validateHealthRecord(input({ type: null, occurredOn: null }), null, TODAY)).toEqual({
      type: 'health.errType',
      occurredOn: 'health.errDate',
    });
  });

  it('allows tomorrow (a time zone ahead) but not later, nor before 1990', () => {
    expect(validateHealthRecord(input({ occurredOn: '2026-12-04' }), VACCINATION, TODAY)).toEqual(
      {}
    );
    expect(
      validateHealthRecord(input({ occurredOn: '2026-12-05' }), VACCINATION, TODAY).occurredOn
    ).toBe('health.errDateFuture');
    expect(
      validateHealthRecord(input({ occurredOn: '1989-12-31' }), VACCINATION, TODAY).occurredOn
    ).toBe('health.errDatePast');
  });

  it('requires what the kind requires, and only that', () => {
    expect(validateHealthRecord(input({ productName: '  ' }), VACCINATION, TODAY)).toEqual({
      productName: 'health.errProduct',
    });
    expect(
      validateHealthRecord(
        input({ type: PetHealthRecordType.VetVisit, productName: '', title: '' }),
        VET_VISIT,
        TODAY
      )
    ).toEqual({ title: 'health.errTitle' });
  });

  it('asks for a weight on a weighing, and keeps any typed weight between 0 and 200 kg', () => {
    const weighing = (weightKg: string) =>
      validateHealthRecord(
        input({ type: PetHealthRecordType.Weight, productName: '', weightKg }),
        WEIGHT,
        TODAY
      ).weightKg;
    expect(weighing('')).toBe('health.errWeight');
    expect(weighing('12,5')).toBeUndefined();
    expect(weighing('0')).toBe('health.errWeightRange');
    expect(weighing('201')).toBe('health.errWeightRange');
    expect(weighing('heavy')).toBe('health.errWeightRange');
  });

  it('puts the next due date after the record and at most five years on', () => {
    const due = (nextDueOn: string) =>
      validateHealthRecord(input({ nextDueOn }), VACCINATION, TODAY).nextDueOn;
    expect(due('2026-12-01')).toBe('health.errNextDue');
    expect(due('2027-12-01')).toBeUndefined();
    expect(due('2031-12-01')).toBeUndefined();
    expect(due('2031-12-02')).toBe('health.errNextDueFar');
  });

  it('puts "valid until" after the record and lets a course end on its first day', () => {
    expect(
      validateHealthRecord(input({ validUntil: '2026-12-01' }), VACCINATION, TODAY).validUntil
    ).toBe('health.errValidUntil');
    const course = (endsOn: string) =>
      validateHealthRecord(
        input({ type: PetHealthRecordType.Medication, endsOn }),
        MEDICATION,
        TODAY
      ).endsOn;
    expect(course('2026-12-01')).toBeUndefined();
    expect(course('2026-11-30')).toBe('health.errEndsOn');
  });

  it("ignores a stale value in a field the kind doesn't take", () => {
    expect(
      validateHealthRecord(input({ validUntil: '2020-01-01', weightKg: '999' }), MEDICATION, TODAY)
    ).toEqual({});
  });
});

describe('toRecordBody', () => {
  it("trims the text, sends blanks as null and drops what the kind doesn't take", () => {
    const body = toRecordBody(
      input({
        title: '  Booster ',
        batchNumber: ' ',
        dosage: 'left over from a medication',
        weightKg: '12',
        nextDueOn: '2027-12-01',
        clinic: ' Vet Novi Sad ',
        notes: '',
        followUpOfRecordId: 8,
      }),
      VACCINATION
    );
    expect(body).toEqual({
      petId: 4,
      type: PetHealthRecordType.Vaccination,
      occurredOn: '2026-12-01',
      title: 'Booster',
      productName: 'Nobivac Rabies',
      batchNumber: null,
      validUntil: null,
      dosage: null,
      frequency: null,
      diagnosis: null,
      treatment: null,
      weightKg: null,
      endsOn: null,
      nextDueOn: '2027-12-01',
      clinic: 'Vet Novi Sad',
      vetName: null,
      notes: null,
      followUpOfRecordId: 8,
      // No set of files given: null leaves the record's files as they are (FE-H3).
      attachments: null,
    });
  });

  it('sends every field while the table is missing, so the API decides', () => {
    const body = toRecordBody(input({ dosage: '5 ml', weightKg: '7.5' }), null);
    expect(body.dosage).toBe('5 ml');
    expect(body.weightKg).toBe(7.5);
  });

  it('round-trips a stored record', () => {
    const record = {
      id: 8,
      petId: 4,
      petName: 'Bela',
      type: PetHealthRecordType.Weight,
      occurredOn: '2026-11-01',
      weightKg: 12.4,
      notes: 'After the diet',
      dueState: 0,
    };
    const body = toRecordBody(toRecordInput(record as any), null);
    expect(body).toEqual(
      expect.objectContaining({ type: 10, occurredOn: '2026-11-01', weightKg: 12.4 })
    );
    expect(body.notes).toBe('After the diet');
    expect(body.title).toBeNull();
  });
});

describe('parseWeight', () => {
  it.each([
    ['12,5', 12.5],
    [' 7.25 ', 7.25],
    ['', null],
    ['abc', null],
    [null, null],
  ])('%p → %p', (value, expected) => {
    expect(parseWeight(value as string | null)).toBe(expected);
  });
});

describe('addToDateOnly', () => {
  it.each([
    ['2026-12-03', { days: 1 }, '2026-12-04'],
    ['2026-12-31', { days: 1 }, '2027-01-01'],
    ['2026-01-31', { months: 1 }, '2026-02-28'],
    ['2028-01-31', { months: 1 }, '2028-02-29'],
    ['2026-08-31', { months: 6 }, '2027-02-28'],
    ['2028-02-29', { years: 1 }, '2029-02-28'],
    ['2026-12-03', { years: 5 }, '2031-12-03'],
  ])('%s + %j = %s', (value, add, expected) => {
    expect(addToDateOnly(value, add)).toBe(expected);
  });
});

describe('writing records', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates with a POST of the body', async () => {
    const body = toRecordBody(input(), VACCINATION);
    await createPetHealthRecord(body);
    expect(mockApiJson).toHaveBeenCalledWith(
      '/api/pet-health-records',
      expect.objectContaining({ method: 'POST', body })
    );
    expect(mockInvalidate).not.toHaveBeenCalled();
  });

  it("updates with a PUT naming the record, and a weighing refreshes the pet's weight", async () => {
    const body = toRecordBody(
      input({ type: PetHealthRecordType.Weight, productName: '', weightKg: '13' }),
      WEIGHT
    );
    await updatePetHealthRecord(9, body);
    expect(mockApiJson).toHaveBeenCalledWith(
      '/api/pet-health-records/9',
      expect.objectContaining({ method: 'PUT', body: { ...body, id: 9 } })
    );
    expect(mockInvalidate).toHaveBeenCalledWith('pets');
  });

  it("deletes with no refresh of the pet: deleting a weighing doesn't change the weight", async () => {
    await deletePetHealthRecord(9);
    expect(mockApiVoid).toHaveBeenCalledWith(
      '/api/pet-health-records/9',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(mockInvalidate).not.toHaveBeenCalled();
  });
});
