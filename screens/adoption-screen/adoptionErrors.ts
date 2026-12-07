import { ApiError } from '../../services/http';

/**
 * The 422 rules that name a field the member can fix (backend `docs/community/adoption-frontend.md`
 * §4.6): the content filter, contact details in a request's texts, money in an accept reply. Their
 * localized message goes under the field the server names.
 */
export const FIELD_RULE_CODES = [
  'Community_ObjectionableContent',
  'Adoption_ContactInMessage',
  'Adoption_MoneyInReply',
] as const;

/** `{ description: "…" }` from a 422 carrying field rules; empty for anything else. */
export function serverFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const errors: Record<string, string> = {};
  for (const detail of error.details) {
    if (!detail.code || !(FIELD_RULE_CODES as readonly string[]).includes(detail.code)) continue;
    const field = ApiError.fieldOf(detail);
    if (field && !errors[field]) errors[field] = detail.message;
  }
  return errors;
}

/** The member hasn't accepted the Community guidelines (the server's word): show them again. */
export const needsGuidelines = (error: unknown) =>
  error instanceof ApiError && error.hasCode('Community_GuidelinesNotAccepted');
