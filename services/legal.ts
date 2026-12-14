/**
 * The Terms of Service and Privacy Policy the app shows and asks people to agree to.
 *
 * The text is a placeholder draft (i18n `legal.*`, en/sr/ru) until the real documents exist. Bump
 * `LEGAL_VERSION` when the text changes: sign-up records the version agreed to
 * (`AcceptedTermsVersion` on the account), so a later change can tell who has seen which.
 */
export const LEGAL_VERSION = '2026-12-14-draft-2';

/** When the current text was last changed (ISO date). */
export const LEGAL_UPDATED = '2026-12-14';

export type LegalDoc = 'terms' | 'privacy';

/**
 * How many numbered sections each document has (`legal.{doc}S{n}Title` / `Body`). The Terms grew
 * "Community" (9) with the health records (Community plan FE-L2, 2026-12-03) and "Adoption" (10)
 * with FE-L1 the same day, so "Changes and contact" is 11; the Privacy Policy is amended in place.
 * The forum (FE-L3, 2026-12-13) adds to Terms 9 and Privacy 2, 4, 5 and 6 without new sections.
 * The adoption follow-ups (FE-A8, the same day, hence `-draft-2`) add the 45-day confirmation rule
 * to Terms 10 and the 12-month hold of a taken-down listing's photos to Privacy 6 (LAW-21).
 * Fostering (FE-FO2, 2026-12-14) adds to Terms 10 (a stay is an arrangement between the two
 * members; PetBooker is no party and checks no home; no fostering agreement yet) and to Privacy 2,
 * 4 and 6 (the stay's data, its reminders, and when its texts are erased) (LAW-23).
 * Files on a health record (FE-H3, the same day, hence `-draft-2`) add to Terms 9 (cover the JMBG
 * on a passport or registration form before attaching it) and to Privacy 2, 5 and 6 (the files are
 * the owner's alone, and a removed one is deleted within the hour) (LAW-18, LAW-24).
 * The texts are drafts written by the team and listed for the lawyer in the backend's
 * `docs/community/review-later.md` (LAW-1, LAW-4, LAW-7, LAW-18, LAW-21, LAW-23, LAW-24).
 */
export const LEGAL_SECTION_COUNTS: Record<LegalDoc, number> = { terms: 11, privacy: 9 };
