/**
 * The Terms of Service and Privacy Policy the app shows and asks people to agree to.
 *
 * The text is a placeholder draft (i18n `legal.*`, en/sr/ru) until the real documents exist. Bump
 * `LEGAL_VERSION` when the text changes: sign-up records the version agreed to
 * (`AcceptedTermsVersion` on the account), so a later change can tell who has seen which.
 */
export const LEGAL_VERSION = '2026-12-03-draft-2';

/** When the current text was last changed (ISO date). */
export const LEGAL_UPDATED = '2026-12-03';

export type LegalDoc = 'terms' | 'privacy';

/**
 * How many numbered sections each document has (`legal.{doc}S{n}Title` / `Body`). The Terms grew
 * "Community" (9) with the health records (Community plan FE-L2, 2026-12-03) and "Adoption" (10)
 * with FE-L1 the same day, so "Changes and contact" is 11; the Privacy Policy is amended in place.
 * The texts are drafts written by the team and listed for the lawyer in the backend's
 * `docs/community/review-later.md` (LAW-1, LAW-4).
 */
export const LEGAL_SECTION_COUNTS: Record<LegalDoc, number> = { terms: 11, privacy: 9 };
