import { getPathFromState, getStateFromPath } from '@react-navigation/native';
import { linking } from '../navigation/linking';
import { isGuestPath } from '../navigation/pendingDeepLink';
import { listingFixture } from './adoptionFixtures';

/** The adoption URLs (backend docs/community/adoption-frontend.md §6.1). */

const config = linking.config!;
const leaf = (path: string) => {
  const state = getStateFromPath(path, config) as any;
  return state.routes[state.routes.length - 1];
};
const stack = (name: string, params?: object) => ({
  index: 1,
  routes: [{ name: 'MainTabs' }, { name, params }],
});

it('opens the list and a listing, both ways', () => {
  expect(leaf('community/adoption').name).toBe('AdoptionList');
  expect(leaf('community/adoption/12')).toMatchObject({
    name: 'AdoptionListingDetail',
    params: { listingId: 12 },
  });
  expect(getPathFromState(stack('AdoptionList') as any, config)).toBe('/community/adoption');
  expect(getPathFromState(stack('AdoptionListingDetail', { listingId: 12 }) as any, config)).toBe(
    '/community/adoption/12'
  );
});

it('keeps the listing head start out of the address', () => {
  const path = getPathFromState(
    stack('AdoptionListingDetail', { listingId: 12, listing: listingFixture() }) as any,
    config
  );
  expect(path).toBe('/community/adoption/12');
});

it('reads "agreement" as the agreement page, never as a listing id', () => {
  expect(leaf('community/adoption/agreement').name).toBe('AdoptionAgreement');
});

it('lets a guest open the list and a listing', () => {
  expect(isGuestPath('community/adoption')).toBe(true);
  expect(isGuestPath('community/adoption/12')).toBe(true);
});
