import type { TranslationKey } from '../../i18n';
import {
  GIVING_MAX_AMOUNT_RSD,
  GIVING_NOTE_MAX_LENGTH,
  GIVING_ORGANISATION_MAX_LENGTH,
  type CommunityGivingEntryDto,
  type CommunityGivingEntryWrite,
} from '../../services/community-giving';

/** The admin form's values: the amount as typed, the day as "YYYY-MM-DD". */
export type GivingEntryFormValues = {
  givenOn: string | null;
  organisationName: string;
  amount: string;
  purpose: number | null;
  note: string;
};

export const EMPTY_GIVING_FORM: GivingEntryFormValues = {
  givenOn: null,
  organisationName: '',
  amount: '',
  purpose: null,
  note: '',
};

/** An entry back in the form, for an edit. */
export function givingFormFromEntry(entry: CommunityGivingEntryDto): GivingEntryFormValues {
  return {
    givenOn: entry.givenOn,
    organisationName: entry.organisationName,
    amount: String(entry.amountRsd),
    purpose: entry.purpose,
    note: entry.note ?? '',
  };
}

/**
 * The amount as a number: spaces dropped, and a comma read as the decimal mark unless a dot is
 * there too ("12500,50", "12 500.50", "12,500.50"); null when it isn't a number.
 */
export function parseGivingAmount(text: string): number | null {
  let value = text.replace(/\s/g, '');
  if (!value) return null;
  value = value.includes('.') ? value.replace(/,/g, '') : value.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export type GivingFormErrors = Partial<Record<keyof GivingEntryFormValues, TranslationKey>>;

/**
 * The server's rules, checked before sending so the admin sees them under the field (the server
 * stays the judge; HARDCODED_VALUES.md). `today` is "YYYY-MM-DD".
 */
export function validateGivingEntry(
  values: GivingEntryFormValues,
  today: string
): GivingFormErrors {
  const errors: GivingFormErrors = {};
  if (!values.givenOn || values.givenOn > today) errors.givenOn = 'giving.errDay';
  const name = values.organisationName.trim();
  if (!name || name.length > GIVING_ORGANISATION_MAX_LENGTH)
    errors.organisationName = 'giving.errOrganisation';
  const amount = parseGivingAmount(values.amount);
  if (amount == null || amount <= 0) errors.amount = 'giving.errAmount';
  else if (amount > GIVING_MAX_AMOUNT_RSD) errors.amount = 'giving.errAmountMax';
  if (values.purpose == null) errors.purpose = 'giving.errPurpose';
  if (values.note.trim().length > GIVING_NOTE_MAX_LENGTH) errors.note = 'giving.errNote';
  return errors;
}

/** The body to send; call only once `validateGivingEntry` found nothing. */
export function toGivingWrite(values: GivingEntryFormValues): CommunityGivingEntryWrite {
  return {
    givenOn: values.givenOn!,
    organisationName: values.organisationName.trim(),
    amountRsd: parseGivingAmount(values.amount)!,
    purpose: values.purpose!,
    note: values.note.trim() || null,
  };
}
