import { resourceForPath } from '../services/cache';

// Which cached resource a write to a path makes stale. A wrong answer either leaves a screen
// showing old data or, as the quote did until 2026-11-13, refreshes half the app for nothing.
describe('resourceForPath', () => {
  it('maps the generated CRUD routes to their resource', () => {
    expect(resourceForPath('/api/bookings')).toBe('bookings');
    expect(resourceForPath('/api/bookings/12')).toBe('bookings');
    expect(resourceForPath('/api/service-discounts/3')).toBe('service-discounts');
  });

  it('maps the unprefixed booking transitions and admin actions', () => {
    expect(resourceForPath('/bookings/12/confirm')).toBe('bookings');
    expect(resourceForPath('/admin/reviews/approve')).toBe('reviews');
    expect(resourceForPath('/payments/bookings/12/pay')).toBe('payments');
    expect(resourceForPath('/auth/change-password')).toBe('users');
  });

  it('maps the adoption routes, the summary and the admin decisions', () => {
    expect(resourceForPath('/api/adoption-listings')).toBe('adoption-listings');
    expect(resourceForPath('/api/adoption-listings/5/withdraw')).toBe('adoption-listings');
    expect(resourceForPath('/api/adoption-listings/summary')).toBe('adoption-listings');
    expect(resourceForPath('/admin/adoption-listings/5/decline')).toBe('adoption-listings');
    expect(resourceForPath('/api/adoption-requests/9/accept')).toBe('adoption-requests');
  });

  it("maps the forum's moderator actions to the post they change (FE-F2)", () => {
    expect(resourceForPath('/admin/forum-topics/3/hide')).toBe('forum-topics');
    expect(resourceForPath('/admin/forum-topics/3/pin')).toBe('forum-topics');
    expect(resourceForPath('/admin/forum-replies/4/remove')).toBe('forum-replies');
    expect(resourceForPath('/api/forum-topics/3/read')).toBe('forum-topics');
  });

  it('treats a price quote as a read: it changes nothing', () => {
    expect(resourceForPath('/api/bookings/quote')).toBeNull();
    expect(resourceForPath('/api/bookings/quote?x=1')).toBeNull();
  });
});
