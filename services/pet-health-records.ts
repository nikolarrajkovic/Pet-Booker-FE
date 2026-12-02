import { apiJson, apiPage, type PagedResult } from './http';
import type { EnumEntry } from './enums';

/**
 * Private health records for the owner's pets (Community, backend `docs/community/health-records.md`).
 * Read side (FE-H1): the overview behind the health home and the hub, a pet's records page by page,
 * one record. The write side (create, update, delete, follow-ups) comes with FE-H2.
 *
 * Owner decisions (D25, 2026-12-02) that shape this file: no "due within" filter and no "oldest"
 * sort, so a list is either newest first or soonest due first.
 */

const PATH = '/api/pet-health-records';

/** The kinds of record (the API's `PetHealthRecordType`, starting at 1). */
export const PetHealthRecordType = {
  VetVisit: 1,
  Vaccination: 2,
  Deworming: 3,
  FleaTick: 4,
  Medication: 5,
  Surgery: 6,
  LabResult: 7,
  Allergy: 8,
  ChronicCondition: 9,
  Weight: 10,
  Other: 11,
} as const;

/** Picker and filter order: the commonest kinds first. */
export const PET_HEALTH_RECORD_TYPE_ORDER: readonly number[] = [2, 1, 3, 4, 5, 10, 7, 6, 8, 9, 11];

/**
 * A record's due state as the API works it out (`dueState`). The app shows it and never derives it
 * again: the rule lives once, on the server's business date.
 */
export const PetHealthDueState = {
  None: 0,
  Upcoming: 1,
  DueSoon: 2,
  Overdue: 3,
  Done: 4,
} as const;

/** List orders the API offers (sent by name). */
export type PetHealthRecordSort = 'Newest' | 'DueSoonest';

/** The type-driven fields, by their wire names (what `/enums` lists per type). */
export type HealthRecordField =
  | 'title'
  | 'productName'
  | 'batchNumber'
  | 'validUntil'
  | 'dosage'
  | 'frequency'
  | 'diagnosis'
  | 'treatment'
  | 'weightKg'
  | 'endsOn'
  | 'nextDueOn';

/** One health record as the API reads it. Date-only fields are "YYYY-MM-DD". */
export type PetHealthRecordDto = {
  id: number;
  petId: number;
  petName: string;
  type: number;
  occurredOn: string;
  title?: string | null;
  productName?: string | null;
  batchNumber?: string | null;
  validUntil?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  diagnosis?: string | null;
  treatment?: string | null;
  weightKg?: number | null;
  endsOn?: string | null;
  clinic?: string | null;
  vetName?: string | null;
  notes?: string | null;
  nextDueOn?: string | null;
  /** The earlier record this one completes; null when that record was deleted. */
  followUpOfRecordId?: number | null;
  /** The record that completed this one's due date, if any. */
  followedUpByRecordId?: number | null;
  dueState?: number;
  createdAt?: string;
  updatedAt?: string;
};

/** The short form the overview carries for a pet's last record and next due item. */
export type PetHealthRecordBriefDto = {
  id: number;
  type: number;
  title?: string | null;
  productName?: string | null;
  weightKg?: number | null;
  occurredOn: string;
  nextDueOn?: string | null;
  dueState: number;
};

export type PetHealthOverviewPetDto = {
  petId: number;
  petName: string;
  petType?: number | null;
  petSpeciesDetail?: string | null;
  petPhotoUrl?: string | null;
  recordCount: number;
  openDueCount: number;
  overdueCount: number;
  dueSoonCount: number;
  lastRecord?: PetHealthRecordBriefDto | null;
  nextDue?: PetHealthRecordBriefDto | null;
  /** When the pet was adopted out through Community; reminders are off for it. */
  adoptedAt?: string | null;
};

export type PetHealthOverviewDto = {
  /** The business date ("YYYY-MM-DD"), used only to word "in {n} days". */
  today: string;
  /** How many days ahead counts as "due soon" (7). */
  dueSoonDays: number;
  pets: PetHealthOverviewPetDto[];
};

/** Every one of the caller's pets with its counts, last record and next due item. */
export function getPetHealthOverview(): Promise<PetHealthOverviewDto> {
  return apiJson<PetHealthOverviewDto>(`${PATH}/overview`, {
    fallback: 'Failed to load health records.',
    context: 'getPetHealthOverview',
  });
}

export type GetPetHealthRecordsParams = {
  petId: number;
  type?: number;
  /** true: only due items still open (soonest first is the natural order for them). */
  openDue?: boolean;
  sort?: PetHealthRecordSort;
  page: number;
  perPage?: number;
};

/** One page of a pet's records. */
export function getPetHealthRecordsPage(
  params: GetPetHealthRecordsParams
): Promise<PagedResult<PetHealthRecordDto>> {
  return apiPage<PetHealthRecordDto>(PATH, {
    query: {
      PetId: params.petId,
      Type: params.type,
      OpenDue: params.openDue,
      Sort: params.sort,
      Page: params.page,
      PerPage: params.perPage ?? 20,
    },
    fallback: 'Failed to load health records.',
    context: 'getPetHealthRecordsPage',
  });
}

export function getPetHealthRecord(id: number): Promise<PetHealthRecordDto> {
  return apiJson<PetHealthRecordDto>(`${PATH}/${id}`, {
    fallback: 'Failed to load the health record.',
    context: 'getPetHealthRecord',
  });
}

/**
 * Which fields a kind of record takes, as the API publishes it on `/enums`
 * (`petHealthRecordType[].requiredFields` / `allowedFields`). Null while the enums are missing:
 * the form then shows every field and the API decides, so the app never keeps its own copy.
 */
export function fieldsFor(
  entries: EnumEntry[] | undefined,
  type: number | null | undefined
): { required: Set<HealthRecordField>; allowed: Set<HealthRecordField> } | null {
  const entry = type ? entries?.find((e) => e.value === type) : undefined;
  if (!entry?.allowedFields) return null;
  return {
    required: new Set((entry.requiredFields ?? []) as HealthRecordField[]),
    allowed: new Set(entry.allowedFields as HealthRecordField[]),
  };
}

/** Whole days from `today` to `dateOnly` (both "YYYY-MM-DD"); negative when it has passed. */
export function daysUntil(dateOnly: string, today: string): number {
  const at = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(dateOnly) - at(today)) / 86_400_000);
}
