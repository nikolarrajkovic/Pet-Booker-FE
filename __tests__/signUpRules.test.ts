import { validateName, validatePhone } from '../screens/register-screen/signUpRules';

/**
 * Review 2026-12-16, T17: sign-up takes what the server takes. The owner chose phones from any
 * country and names in any letters; AuthApi's `AuthInputValidation` holds the same two rules.
 */
describe('sign-up names', () => {
  it.each(['Анна', 'Mary Ann', "O'Brien", 'D’Angelo', 'Jean-Luc', 'Đorđe', 'Zoë', 'Şükrü'])(
    'takes %s',
    (name) => expect(validateName(name)).toBe('')
  );

  it.each(['A', 'Ana2', '-Ana', "Ana'", 'Ana@Pet', 'x'.repeat(51)])('refuses %s', (name) =>
    expect(validateName(name)).toBe('register.errNameInvalid')
  );

  it('asks for a name when there is none', () => {
    expect(validateName('  ')).toBe('register.errNameRequired');
  });
});

describe('sign-up phones', () => {
  it.each(['+44 7911 123456', '+79161234567', '+381 64 1112233', '+38641234567'])(
    'takes %s',
    (phone) => expect(validatePhone(phone)).toBe('')
  );

  it.each(['0641234567', '+0441234567', '+3816412', '+4479111234567890'])('refuses %s', (phone) =>
    expect(validatePhone(phone)).toBe('register.errPhoneInvalid')
  );
});
