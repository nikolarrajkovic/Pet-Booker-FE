/**
 * The Terms of Service and Privacy Policy the app shows and asks people to agree to.
 *
 * The text is a placeholder draft (i18n `legal.*`, en/sr/ru) until the real documents exist. Bump
 * `LEGAL_VERSION` when the text changes: sign-up records the version agreed to
 * (`AcceptedTermsVersion` on the account), so a later change can tell who has seen which.
 */
export const LEGAL_VERSION = '2026-12-03-draft';

/** When the current text was last changed (ISO date). */
export const LEGAL_UPDATED = '2026-12-03';

export type LegalDoc = 'terms' | 'privacy';

/**
 * How many numbered sections each document has (`legal.{doc}S{n}Title` / `Body`). The Terms grew a
 * "Community" section (9) with the health records in 2026-12 (Community plan FE-L2), and "Changes and
 * contact" moved to 10; adoption (FE-L1) and the forum (FE-L3) add theirs the same way. The texts are
 * drafts written by the team and listed for the lawyer in the backend's
 * `docs/community/review-later.md`.
 */
export const LEGAL_SECTION_COUNTS: Record<LegalDoc, number> = { terms: 10, privacy: 9 };
