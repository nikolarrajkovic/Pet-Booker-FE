/**
 * Sign-up's name and phone rules, the same as the server's (AuthApi `AuthInputValidation`, and
 * the profile's `UserValidators`). Each returns a translation key, or '' when the value is valid.
 *
 * Review 2026-12-16, T17: names took only Latin and Serbian letters and the server took only
 * +381 numbers, while the phone field offers every country. The owner chose any country and any
 * letters, on both sides.
 */

/** Letters of any script, with spaces, hyphens or apostrophes between them; 2-50 characters. */
const NAME = /^(?=.{2,50}$)\p{L}(?:[\p{L}\p{M}'’ -]*[\p{L}\p{M}])?$/u;

/** "+", a country code that doesn't start with 0, and 8-15 digits in all (E.164). */
const PHONE = /^\+[1-9]\d{7,14}$/;

export function validateName(v: string) {
  if (!v.trim()) return 'register.errNameRequired';
  if (!NAME.test(v.trim())) return 'register.errNameInvalid';
  return '';
}

export function validatePhone(v: string) {
  if (!v.trim()) return 'register.errPhoneRequired';
  // The phone field sends the picker's dial code and the number as typed; the server drops the
  // separators the same way before it checks.
  if (!PHONE.test(v.trim().replace(/[\s\-.()/]/g, ''))) return 'register.errPhoneInvalid';
  return '';
}
