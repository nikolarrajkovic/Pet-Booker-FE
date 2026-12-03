import type { TranslationKey } from '../../i18n';
import {
  MAX_DUE_YEARS_AHEAD,
  parseWeight,
  type HealthRecordField,
  type PetHealthRecordInput,
} from '../../services/pet-health-records';
import { addToDateOnly } from './healthDates';

/** The form fields a message can sit under. */
export type HealthFormField =
  | 'type'
  | 'occurredOn'
  | 'title'
  | 'productName'
  | 'weightKg'
  | 'validUntil'
  | 'endsOn'
  | 'nextDueOn';

export type HealthFormErrors = Partial<Record<HealthFormField, TranslationKey>>;

/** The oldest date a record may carry (the API's rule). */
export const EARLIEST_RECORD_DATE = '1990-01-01';

/**
 * The record form's checks, the same rules the API's `PetHealthRecordDtoValidator` applies
 * (backend `docs/community/health-records.md` §4.3), so most mistakes are named under their field
 * before a request is sent. The API stays the judge: whatever it still refuses comes back as its
 * own message. `fields` null (enums not loaded) skips the per-type required checks.
 *
 * Dates are "YYYY-MM-DD" strings, which compare correctly as text.
 */
export function validateHealthRecord(
  input: PetHealthRecordInput,
  fields: { required: Set<HealthRecordField>; allowed: Set<HealthRecordField> } | null,
  today: string
): HealthFormErrors {
  const errors: HealthFormErrors = {};
  const required = (field: HealthRecordField) => !!fields?.required.has(field);
  const shown = (field: HealthRecordField) => !fields || fields.allowed.has(field);

  if (input.type == null) errors.type = 'health.errType';

  const date = input.occurredOn;
  if (!date) errors.occurredOn = 'health.errDate';
  else if (date > addToDateOnly(today, { days: 1 })) errors.occurredOn = 'health.errDateFuture';
  else if (date < EARLIEST_RECORD_DATE) errors.occurredOn = 'health.errDatePast';

  if (required('title') && !input.title.trim()) errors.title = 'health.errTitle';
  if (required('productName') && !input.productName.trim())
    errors.productName = 'health.errProduct';

  if (shown('weightKg')) {
    const weight = parseWeight(input.weightKg);
    if (input.weightKg.trim() && (weight == null || weight <= 0 || weight > 200)) {
      errors.weightKg = 'health.errWeightRange';
    } else if (required('weightKg') && weight == null) {
      errors.weightKg = 'health.errWeight';
    }
  }

  // The date rules below need the record's own date to compare with.
  if (date) {
    if (shown('nextDueOn') && input.nextDueOn) {
      if (input.nextDueOn <= date) errors.nextDueOn = 'health.errNextDue';
      else if (input.nextDueOn > addToDateOnly(date, { years: MAX_DUE_YEARS_AHEAD })) {
        errors.nextDueOn = 'health.errNextDueFar';
      }
    }
    if (shown('validUntil') && input.validUntil && input.validUntil <= date) {
      errors.validUntil = 'health.errValidUntil';
    }
    if (shown('endsOn') && input.endsOn && input.endsOn < date) {
      errors.endsOn = 'health.errEndsOn';
    }
  }
  return errors;
}
