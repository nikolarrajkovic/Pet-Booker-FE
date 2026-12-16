/**
 * How a person is named to someone else (services/users.ts). The API sends a blank `userName` to
 * anyone but the person and admins (backend review 2026-12-16, T03): a username is a login
 * identifier, so a review or a booking names its author by display name.
 */
import { customerName } from '../services/users';

describe('customerName', () => {
  it('uses the display name when the username is withheld', () => {
    expect(customerName({ displayName: 'Ana P.', userName: '' })).toBe('Ana P.');
  });

  it("falls back to the caller's wording when neither is known", () => {
    expect(customerName({ displayName: '', userName: '' }, 'Customer')).toBe('Customer');
    expect(customerName(null, 'Customer')).toBe('Customer');
  });

  it('still reads a username from an older API that sends it alone', () => {
    expect(customerName({ userName: 'ana_92' })).toBe('ana_92');
  });
});
