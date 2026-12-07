import { getPathFromState, getStateFromPath } from '@react-navigation/native';
import { linking } from '../navigation/linking';
import { isGuestPath } from '../navigation/pendingDeepLink';
import { listingFixture, requestFixture } from './adoptionFixtures';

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

it('opens the listing form: new, from a pet, List again, and an edit', () => {
  expect(leaf('community/adoption/new').name).toBe('CreateAdoptionListing');
  expect(leaf('community/adoption/new?fromPetId=4').params).toEqual({ fromPetId: 4 });
  expect(leaf('community/adoption/new?fromListingId=12').params).toEqual({ fromListingId: 12 });
  expect(leaf('community/adoption/12/edit')).toMatchObject({
    name: 'EditAdoptionListing',
    params: { listingId: 12 },
  });
  expect(
    getPathFromState(
      stack('EditAdoptionListing', { listingId: 12, listing: listingFixture() }) as any,
      config
    )
  ).toBe('/community/adoption/12/edit');
});

it('signs a guest in before the listing form', () => {
  expect(isGuestPath('community/adoption/new')).toBe(false);
  expect(isGuestPath('community/adoption/12/edit')).toBe(false);
});

it('opens the admin queue at admin/adoption-listings, never as a guest', () => {
  expect(leaf('admin/adoption-listings').name).toBe('AdminAdoptionListings');
  expect(isGuestPath('admin/adoption-listings')).toBe(false);
});

it('opens the request form, My adoptions and a request (FE-A5)', () => {
  expect(leaf('community/adoption/12/request')).toMatchObject({
    name: 'RequestAdoption',
    params: { listingId: 12 },
  });
  expect(leaf('community/adoption/mine').name).toBe('MyAdoptions');
  expect(leaf('community/adoption/mine?tab=received&listingId=12').params).toEqual({
    tab: 'received',
    listingId: 12,
  });
  expect(leaf('community/adoption/requests/70')).toMatchObject({
    name: 'AdoptionRequestDetail',
    params: { requestId: 70 },
  });
  expect(
    getPathFromState(
      stack('RequestAdoption', { listingId: 12, listing: listingFixture() }) as any,
      config
    )
  ).toBe('/community/adoption/12/request');
  expect(
    getPathFromState(
      stack('AdoptionRequestDetail', { requestId: 70, request: requestFixture() }) as any,
      config
    )
  ).toBe('/community/adoption/requests/70');
});

it('signs a guest in before the request pages', () => {
  expect(isGuestPath('community/adoption/12/request')).toBe(false);
  expect(isGuestPath('community/adoption/mine')).toBe(false);
  expect(isGuestPath('community/adoption/requests/70')).toBe(false);
});

it('opens Add Pet from an adopted listing with a numeric id', () => {
  expect(leaf('pets/new?fromAdoptionListingId=12')).toMatchObject({
    name: 'AddPet',
    params: { fromAdoptionListingId: 12 },
  });
});
