/**
 * How one side of an adoption tells the other how to reach them (backend
 * `docs/community/adoption-frontend.md` §2.4): the phone or e-mail on their account, or something
 * they type. Nothing is preselected: a contact leaves the platform only when the member picks it.
 * Used by the request form (the requester's contact) and the accept dialog (the lister's reply).
 */

export type ContactKind = 'phone' | 'email' | 'other';
export type ContactChoice = { kind: ContactKind | null; other: string };
export const EMPTY_CONTACT: ContactChoice = { kind: null, other: '' };

/** The account fields a choice reads; `GET /api/users/{id}` returns them to the user themself. */
export type ContactUser = { phone?: string | null; email?: string | null } | null | undefined;

/** The chips to offer: the account's phone and e-mail when it has them, and always "Something else". */
export function contactChoiceOptions(user: ContactUser): ContactKind[] {
  const kinds: ContactKind[] = [];
  if (user?.phone?.trim()) kinds.push('phone');
  if (user?.email?.trim()) kinds.push('email');
  kinds.push('other');
  return kinds;
}

/** What goes out for a choice, trimmed; empty when nothing usable is chosen. */
export function contactValue(choice: ContactChoice, user: ContactUser): string {
  switch (choice.kind) {
    case 'phone':
      return user?.phone?.trim() ?? '';
    case 'email':
      return user?.email?.trim() ?? '';
    case 'other':
      return choice.other.trim();
    default:
      return '';
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const PHONE_CHARS = /^\+?[\d\s\-()]+$/;

/**
 * A phone number (7–15 digits, an optional leading `+`, spaces, dashes and brackets) or an e-mail
 * address: what the server accepts as a requester's contact. The server decides; this is the
 * pre-check.
 */
export function isPhoneOrEmail(text: string | null | undefined): boolean {
  const value = text?.trim() ?? '';
  if (!value) return false;
  if (EMAIL.test(value)) return true;
  if (!PHONE_CHARS.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}
