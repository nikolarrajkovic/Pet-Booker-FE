import { apiJson, apiPage, apiVoid, type PagedResult } from './http';
import { invalidate } from './cache';
import type { EnumEntry } from './enums';
import { uploadFile } from './files';

/**
 * Private health records for the owner's pets (Community, backend `docs/community/health-records.md`).
 * Read side (FE-H1): the overview behind the health home and the hub, a pet's records page by page,
 * one record. Write side (FE-H2): create, update, delete; a follow-up is a create that names the
 * due item it completes (`followUpOfRecordId`).
 *
 * Files on a record (FE-H3, against BE-H3): up to ten photos and PDFs, private to the pet's owner.
 * They upload one per request when the record is saved, and open through a five-minute signed link
 * (`getPetHealthAttachmentLink`, `services/private-files.ts`).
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

/** What an attachment is (the API's `contentType` on a record's attachment). */
export const HealthAttachmentKind = { Image: 0, Pdf: 1 } as const;

/** How many files a record may carry (the API refuses more). */
export const HEALTH_ATTACHMENT_MAX = 10;

/**
 * The largest file the app accepts: 9 MB. One upload request may be 10 MB in all, multipart framing
 * included, so a file the app accepts always fits under the server's limit.
 */
export const HEALTH_ATTACHMENT_MAX_BYTES = 9 * 1024 * 1024;

/** A file on a stored record, oldest first. `src` is a private `/files/...` path. */
export type PetHealthRecordAttachmentDto = {
  id: number;
  name: string;
  src: string;
  mimeType: string;
  contentType: number;
  sizeBytes: number;
  uploadedAt?: string;
};

/**
 * An attachment in the record form: one the record already has (kept by its id), or a file picked
 * on this device. A picked file gets its `fileUploadId` once uploaded, so a save that fails after
 * the uploads doesn't upload it again on the next try.
 */
export type AttachmentInput =
  | { kind: 'kept'; attachment: PetHealthRecordAttachmentDto }
  | {
      kind: 'local';
      key: string;
      uri: string;
      fileName: string;
      mimeType: string;
      sizeBytes?: number;
      fileUploadId?: number;
    };

/** One attachment as the API takes it: `{ id }` keeps one, `{ fileUploadId, name }` adds one. */
export type AttachmentBody = { id: number } | { fileUploadId: number; name: string | null };

export const isPdfAttachment = (a: { mimeType?: string | null; contentType?: number }) =>
  a.contentType === HealthAttachmentKind.Pdf || a.mimeType === 'application/pdf';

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
  /** The record's files, oldest first (BE-H3; absent from an older API, read as none). */
  attachments?: PetHealthRecordAttachmentDto[];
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

/** Longest text the API keeps per field (the constants on the backend's `PetHealthRecord`). */
export const HEALTH_TEXT_MAX = {
  title: 200,
  productName: 200,
  batchNumber: 100,
  dosage: 200,
  frequency: 200,
  clinic: 200,
  vetName: 200,
  diagnosis: 2000,
  treatment: 2000,
  notes: 2000,
} as const;

/** How far ahead a due date may be set, in years after the record's date. */
export const MAX_DUE_YEARS_AHEAD = 5;

/** What the record form holds: dates as "YYYY-MM-DD", the weight as typed. */
export type PetHealthRecordInput = {
  petId: number;
  type: number | null;
  occurredOn: string | null;
  title: string;
  productName: string;
  batchNumber: string;
  validUntil: string | null;
  dosage: string;
  frequency: string;
  diagnosis: string;
  treatment: string;
  weightKg: string;
  endsOn: string | null;
  nextDueOn: string | null;
  clinic: string;
  vetName: string;
  notes: string;
  followUpOfRecordId: number | null;
  /**
   * The record's files. Undefined when the stored record said nothing about them (an older API):
   * the body then sends null, which keeps whatever the record has, rather than an empty set.
   */
  attachments?: AttachmentInput[];
};

/** The body the API takes on create and update (`PetHealthRecordDto`). */
export type PetHealthRecordBody = {
  id?: number;
  petId: number;
  type: number | null;
  occurredOn: string | null;
  title: string | null;
  productName: string | null;
  batchNumber: string | null;
  validUntil: string | null;
  dosage: string | null;
  frequency: string | null;
  diagnosis: string | null;
  treatment: string | null;
  weightKg: number | null;
  endsOn: string | null;
  nextDueOn: string | null;
  clinic: string | null;
  vetName: string | null;
  notes: string | null;
  followUpOfRecordId: number | null;
  /** The whole set of files (`[]` removes them all); null leaves them as they are. */
  attachments: AttachmentBody[] | null;
};

const text = (value: string | null | undefined) => value?.trim() || null;

/** "12,5" or "12.5" → 12.5; anything that isn't a number → null. */
export function parseWeight(value: string | null | undefined): number | null {
  const normalized = (value ?? '').trim().replace(',', '.');
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * The form's values as the API takes them. A field the record's kind doesn't take is sent as null:
 * the API refuses a detail that doesn't apply rather than dropping it, so switching the type in the
 * form must not carry the old type's details along. `fields` null (enums not loaded) sends all.
 * `attachments` comes from `uploadAttachments` (the files, uploaded); left out, the record's files
 * stay as they are.
 */
export function toRecordBody(
  input: PetHealthRecordInput,
  fields: { allowed: Set<HealthRecordField> } | null,
  attachments: AttachmentBody[] | null = null
): PetHealthRecordBody {
  const keep = <T>(field: HealthRecordField, value: T): T | null =>
    !fields || fields.allowed.has(field) ? value : null;
  return {
    petId: input.petId,
    type: input.type,
    occurredOn: input.occurredOn,
    title: keep('title', text(input.title)),
    productName: keep('productName', text(input.productName)),
    batchNumber: keep('batchNumber', text(input.batchNumber)),
    validUntil: keep('validUntil', input.validUntil),
    dosage: keep('dosage', text(input.dosage)),
    frequency: keep('frequency', text(input.frequency)),
    diagnosis: keep('diagnosis', text(input.diagnosis)),
    treatment: keep('treatment', text(input.treatment)),
    weightKg: keep('weightKg', parseWeight(input.weightKg)),
    endsOn: keep('endsOn', input.endsOn),
    nextDueOn: keep('nextDueOn', input.nextDueOn),
    clinic: text(input.clinic),
    vetName: text(input.vetName),
    notes: text(input.notes),
    followUpOfRecordId: input.followUpOfRecordId,
    attachments,
  };
}

/** A stored record as form values (edit, and the body of "remove the due date"). */
export function toRecordInput(record: PetHealthRecordDto): PetHealthRecordInput {
  return {
    petId: record.petId,
    type: record.type,
    occurredOn: record.occurredOn?.slice(0, 10) ?? null,
    title: record.title ?? '',
    productName: record.productName ?? '',
    batchNumber: record.batchNumber ?? '',
    validUntil: record.validUntil?.slice(0, 10) ?? null,
    dosage: record.dosage ?? '',
    frequency: record.frequency ?? '',
    diagnosis: record.diagnosis ?? '',
    treatment: record.treatment ?? '',
    weightKg: record.weightKg != null ? String(record.weightKg) : '',
    endsOn: record.endsOn?.slice(0, 10) ?? null,
    nextDueOn: record.nextDueOn?.slice(0, 10) ?? null,
    clinic: record.clinic ?? '',
    vetName: record.vetName ?? '',
    notes: record.notes ?? '',
    followUpOfRecordId: record.followUpOfRecordId ?? null,
    attachments: record.attachments?.map((attachment) => ({ kind: 'kept' as const, attachment })),
  };
}

/**
 * Uploads the form's new files, one request each and one after another (the API edge refuses a
 * request over 12 MB, so several PDFs in one bulk request would fail), and returns the record's
 * whole set as the API takes it, plus the form's items with the new ids filled in. A file uploaded
 * by an earlier try that failed later is not uploaded again. `onProgress(n, total)` is called before
 * each upload. Undefined in, null out: the record's files are left as they are.
 */
export async function uploadAttachments(
  items: AttachmentInput[] | undefined,
  onProgress?: (n: number, total: number) => void
): Promise<{ body: AttachmentBody[] | null; items: AttachmentInput[] | undefined }> {
  if (!items) return { body: null, items };
  const pending = items.filter((i) => i.kind === 'local' && i.fileUploadId == null).length;
  let n = 0;
  const done: AttachmentInput[] = [];
  for (const item of items) {
    if (item.kind === 'local' && item.fileUploadId == null) {
      n += 1;
      onProgress?.(n, pending);
      const uploaded = await uploadFile(item.uri, item.fileName, item.mimeType);
      done.push({ ...item, fileUploadId: Number(uploaded.id) });
    } else {
      done.push(item);
    }
  }
  const body: AttachmentBody[] = done.map((item) =>
    item.kind === 'kept'
      ? { id: item.attachment.id }
      : { fileUploadId: item.fileUploadId!, name: item.fileName || null }
  );
  return { body, items: done };
}

/** A five-minute link to one of a record's files (image or PDF): `{ url, expiresAt }`. */
export function getPetHealthAttachmentLink(
  recordId: number,
  attachmentId: number
): Promise<{ url: string; expiresAt: string }> {
  return apiJson<{ url: string; expiresAt: string }>(
    `${PATH}/${recordId}/attachments/${attachmentId}/link`,
    { fallback: 'Failed to open the file.', context: 'getPetHealthAttachmentLink' }
  );
}

// A Weight record sets the pet's weight on the server, so the pet's own screens refresh too.
const afterWrite = (type: number | null) => {
  if (type === PetHealthRecordType.Weight) invalidate('pets');
};

export async function createPetHealthRecord(
  body: PetHealthRecordBody
): Promise<PetHealthRecordDto> {
  const saved = await apiJson<PetHealthRecordDto>(PATH, {
    method: 'POST',
    body,
    fallback: 'Failed to save the health record.',
    context: 'createPetHealthRecord',
  });
  afterWrite(body.type);
  return saved;
}

export async function updatePetHealthRecord(
  id: number,
  body: PetHealthRecordBody
): Promise<PetHealthRecordDto> {
  const saved = await apiJson<PetHealthRecordDto>(`${PATH}/${id}`, {
    method: 'PUT',
    body: { ...body, id },
    fallback: 'Failed to save the health record.',
    context: 'updatePetHealthRecord',
  });
  afterWrite(body.type);
  return saved;
}

/**
 * Deletes a record for good: the API erases it at once (D25), with no way back. Deleting a weighing
 * leaves the pet's weight as it is (the server's rule), so only the health lists refresh.
 */
export async function deletePetHealthRecord(id: number): Promise<void> {
  await apiVoid(`${PATH}/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete the health record.',
    context: 'deletePetHealthRecord',
  });
}
