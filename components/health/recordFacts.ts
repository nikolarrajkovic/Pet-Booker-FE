import { formatNumber } from '../../i18n/numbers';
import { formatShortDate } from '../../i18n/dates';
import { parseDateOnly } from '../../services/date-only';
import { PetHealthRecordType, type PetHealthRecordDto } from '../../services/pet-health-records';
import type { TranslationKey } from '../../i18n';

const T = PetHealthRecordType;

/** What a record's `title` means for its kind ("Reason for visit", "Allergen", …). */
export function titleLabelKey(type: number): TranslationKey {
  switch (type) {
    case T.VetVisit:
      return 'health.titleVetVisit';
    case T.Surgery:
      return 'health.titleSurgery';
    case T.LabResult:
      return 'health.titleLabResult';
    case T.Allergy:
      return 'health.titleAllergy';
    case T.ChronicCondition:
      return 'health.titleChronicCondition';
    case T.Vaccination:
      return 'health.titleVaccination';
    default:
      return 'health.titleGeneric';
  }
}

function productLabelKey(type: number): TranslationKey {
  if (type === T.Vaccination) return 'health.productVaccination';
  if (type === T.Medication) return 'health.productMedication';
  return 'health.product';
}

function diagnosisLabelKey(type: number): TranslationKey {
  switch (type) {
    case T.Surgery:
      return 'health.diagnosisSurgery';
    case T.LabResult:
      return 'health.diagnosisLabResult';
    case T.Allergy:
      return 'health.diagnosisAllergy';
    case T.VetVisit:
    case T.ChronicCondition:
      return 'health.diagnosisVetVisit';
    default:
      return 'health.diagnosisOther';
  }
}

const dateText = (value?: string | null) => {
  const date = parseDateOnly(value);
  return date ? formatShortDate(date) : '';
};

/**
 * A record's details as label/value rows, labelled for its kind, only the ones filled in. The
 * field the record's subject already shows (its title, else its product) is left out, so the page
 * doesn't say it twice. User text is shown as written.
 */
export function recordFacts(
  record: PetHealthRecordDto
): { key: string; labelKey: TranslationKey; value: string }[] {
  const subjectField = record.title?.trim()
    ? 'title'
    : record.productName?.trim()
      ? 'productName'
      : record.weightKg
        ? 'weightKg'
        : null;

  const rows: { key: string; labelKey: TranslationKey; value: string }[] = [
    { key: 'title', labelKey: titleLabelKey(record.type), value: record.title?.trim() ?? '' },
    {
      key: 'productName',
      labelKey: productLabelKey(record.type),
      value: record.productName?.trim() ?? '',
    },
    { key: 'batchNumber', labelKey: 'health.batchNumber', value: record.batchNumber?.trim() ?? '' },
    { key: 'validUntil', labelKey: 'health.validUntil', value: dateText(record.validUntil) },
    { key: 'dosage', labelKey: 'health.dosage', value: record.dosage?.trim() ?? '' },
    { key: 'frequency', labelKey: 'health.frequency', value: record.frequency?.trim() ?? '' },
    {
      key: 'weightKg',
      labelKey: 'health.weightKg',
      value: record.weightKg ? `${formatNumber(record.weightKg)} kg` : '',
    },
    {
      key: 'diagnosis',
      labelKey: diagnosisLabelKey(record.type),
      value: record.diagnosis?.trim() ?? '',
    },
    { key: 'treatment', labelKey: 'health.treatment', value: record.treatment?.trim() ?? '' },
    {
      key: 'endsOn',
      labelKey: record.type === T.Medication ? 'health.endsOnMedication' : 'health.endsOnResolved',
      value: dateText(record.endsOn),
    },
    { key: 'clinic', labelKey: 'health.clinic', value: record.clinic?.trim() ?? '' },
    { key: 'vetName', labelKey: 'health.vetName', value: record.vetName?.trim() ?? '' },
    { key: 'notes', labelKey: 'health.notes', value: record.notes?.trim() ?? '' },
  ];
  return rows.filter((row) => row.value && row.key !== subjectField);
}

/** "12 Mar 2026" for a date-only string, empty when missing. */
export function formatRecordDate(value?: string | null): string {
  return dateText(value);
}
