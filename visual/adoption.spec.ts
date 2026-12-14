import { test, expect, type Page } from '@playwright/test';
import { signIn, mockApi, open } from './mock-api';

/**
 * The adoption screens (backend `docs/community/adoption-frontend.md` §7): the list, a listing,
 * the listing form, My adoptions, a request (accepted, with the contacts and the handover card,
 * and completed) and the admin queue. Adoption is dark in the apps, but every screen opens by its
 * address, which is what these photograph.
 *
 * Every non-list path is answered explicitly: the mock answers anything else with an empty page,
 * which would photograph a screen that never happens. The clock is fixed, because a listing shows
 * the animal's age and a request its dates.
 */

const NOW = new Date('2026-12-08T10:00:00');

const member = (id: number, displayName: string) => ({ id, displayName, avatarUrl: null });
const ANA = member(3, 'Ana P.');
const MARKO = member(9, 'Marko J.');

const listing = (over: Record<string, unknown> = {}) => ({
  id: 12,
  listedBy: ANA,
  petId: null,
  title: 'Mila is looking for a home',
  name: 'Mila',
  species: 1,
  speciesDetail: null,
  breed: 'Mixed breed',
  sex: 2,
  birthDate: '2024-11-20',
  isBirthDateEstimated: true,
  availableFrom: null,
  foundHoldUntil: null,
  ageBand: 2,
  size: 1,
  color: 'Black',
  description:
    'A calm, affectionate dog who loves long walks and gets on well with children and other dogs. Used to a flat.',
  goodWithChildren: true,
  goodWithDogs: true,
  goodWithCats: null,
  houseTrained: true,
  isVaccinated: true,
  isDewormed: true,
  isSterilized: false,
  isMicrochipped: true,
  healthNotes: null,
  situation: 1,
  city: 'Novi Sad',
  municipality: 'Liman',
  adopterRequirements: 'A home with a garden or daily long walks.',
  photos: [],
  photoUrl: null,
  approvalStatus: 1,
  declineReason: null,
  moderationFlags: null,
  createdByAdminUserId: null,
  status: 0,
  takenDown: false,
  takenDownAt: null,
  reservedAt: null,
  closedAt: null,
  lastConfirmedAt: null,
  acceptsRequests: true,
  isMine: false,
  openRequestCount: null,
  pendingRequestCount: null,
  myRequest: null,
  acceptedRequest: null,
  acceptCount: null,
  releaseCount: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...over,
});

const LISTINGS = [
  listing(),
  listing({
    id: 13,
    title: 'Luna, a gentle two-year-old cat',
    name: 'Luna',
    species: 2,
    breed: null,
    size: null,
    city: 'Belgrade',
    municipality: null,
    listedBy: MARKO,
  }),
  listing({
    id: 14,
    title: 'Žuća needs a quiet home',
    name: 'Žuća',
    status: 1,
    acceptsRequests: false,
    city: 'Niš',
    municipality: null,
  }),
  listing({
    id: 15,
    title: 'A friendly dwarf rabbit',
    name: 'Zeka',
    species: 64,
    speciesDetail: 'Dwarf rabbit',
    breed: null,
    size: null,
    ageBand: null,
    birthDate: '2025-06-01',
    city: 'Novi Sad',
  }),
];

const page = (items: unknown[]) => ({
  items,
  totalItems: items.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
});

const card = {
  id: 12,
  title: 'Mila is looking for a home',
  name: 'Mila',
  species: 1,
  speciesDetail: null,
  breed: 'Mixed breed',
  sex: 2,
  city: 'Novi Sad',
  photoUrl: null,
  status: 1,
  approvalStatus: 1,
  takenDown: false,
  reservedAt: '2026-12-03T10:00:00Z',
  listedBy: ANA,
};

const request = (over: Record<string, unknown> = {}) => ({
  id: 70,
  adoptionListingId: 12,
  adoptionListing: card,
  requester: MARKO,
  message:
    'We have a large fenced garden and work from home, so Mila would rarely be alone. We had a dog for twelve years.',
  city: 'Niš',
  housingType: 1,
  yardType: 2,
  isRenting: false,
  landlordAllowsPets: null,
  hasChildren: true,
  hasOtherPets: false,
  otherPetsDetails: null,
  experience: 'A mixed-breed dog for twelve years.',
  hoursAlonePerDay: 2,
  requesterContact: 'marko@example.rs',
  confirmsAdult: true,
  acceptsAgreement: false,
  agreementVersion: null,
  status: 1,
  declineReason: null,
  listerContactReply: '+381 63 555 0101',
  decidedAt: '2026-12-03T10:00:00Z',
  closedAt: null,
  createdAt: '2026-12-02T10:00:00Z',
  updatedAt: '2026-12-03T10:00:00Z',
  isMine: true,
  isForMyListing: false,
  requesterAdoptionsLastYear: null,
  closedByModerator: false,
  answersWithheld: false,
  ...over,
});

const SUMMARY = {
  activeListings: 2,
  listingsInReview: 0,
  listingsDeclined: 0,
  receivedPending: 2,
  sentOpen: 1,
  sentAccepted: 1,
  awaitingModeration: 3,
  sentOpenTowardCap: 1,
  maxOpenListings: 5,
  maxOpenRequests: 5,
};

const AGREEMENT_INFO = {
  version: null,
  effectiveOn: null,
  isDraft: false,
  published: false,
  prevailingLanguage: 'sr',
  files: [],
};

/** The routes every adoption screen reads, on top of the shared mock. */
const ADOPTION_ROUTES = {
  '/api/adoption-listings': page(LISTINGS),
  '/api/adoption-listings/12': listing(),
  '/api/adoption-listings/summary': SUMMARY,
  '/api/adoption-agreement/info': AGREEMENT_INFO,
  '/api/community-guidelines': {
    mustAccept: false,
    acceptedVersion: '2026-12-01',
    currentVersion: '2026-12-01',
  },
};

async function shoot(
  pageObj: Page,
  name: string,
  projectName: string,
  path: string,
  overrides: Record<string, unknown> = {},
  options: { signedIn?: boolean } = {}
) {
  await pageObj.clock.setFixedTime(NOW);
  if (options.signedIn !== false) await signIn(pageObj);
  else await pageObj.addInitScript(() => localStorage.setItem('app_language', 'en'));
  await mockApi(pageObj, { ...ADOPTION_ROUTES, ...overrides });
  await open(pageObj, path);
  await expect(pageObj).toHaveScreenshot(`${name}-${projectName}.png`, { fullPage: true });
}

test.describe('adoption', () => {
  test('adoption list', async ({ page: p }, info) => {
    await shoot(
      p,
      'adoption-list',
      info.project.name,
      '/community/adoption',
      {},
      {
        signedIn: false,
      }
    );
  });

  test('adoption list empty', async ({ page: p }, info) => {
    await shoot(p, 'adoption-list-empty', info.project.name, '/community/adoption', {
      '/api/adoption-listings': page([]),
    });
  });

  test('adoption listing', async ({ page: p }, info) => {
    await shoot(p, 'adoption-detail', info.project.name, '/community/adoption/12');
  });

  test('adoption listing form', async ({ page: p }, info) => {
    await shoot(p, 'adoption-new', info.project.name, '/community/adoption/new', {
      '/api/users/1': {
        id: 1,
        userName: 'test_user',
        firstName: 'Test',
        lastName: 'User',
        email: 'test@example.com',
        phone: '+381641234567',
        dateOfBirth: '1990-01-01',
        address: { city: 'Novi Sad' },
      },
    });
  });

  test('my adoptions, requests received', async ({ page: p }, info) => {
    await shoot(
      p,
      'my-adoptions-received',
      info.project.name,
      '/community/adoption/mine?tab=received',
      {
        '/api/adoption-requests': page([
          request({ status: 0, isMine: false, isForMyListing: true, decidedAt: null }),
          request({
            id: 71,
            status: 0,
            isMine: false,
            isForMyListing: true,
            decidedAt: null,
            requester: member(10, 'Jelena S.'),
            message: 'I work from home and have looked after dogs for years.',
          }),
        ]),
      }
    );
  });

  test('adoption request, accepted', async ({ page: p }, info) => {
    await shoot(p, 'adoption-request', info.project.name, '/community/adoption/requests/70', {
      '/api/adoption-requests/70': request(),
    });
  });

  test('adoption request, completed', async ({ page: p }, info) => {
    await shoot(
      p,
      'adoption-request-completed',
      info.project.name,
      '/community/adoption/requests/70',
      {
        '/api/adoption-requests/70': request({
          status: 5,
          closedAt: '2026-12-06T10:00:00Z',
          adoptionListing: { ...card, status: 2 },
        }),
      }
    );
  });

  test('admin adoption listings', async ({ page: p }, info) => {
    await shoot(p, 'admin-adoption-listings', info.project.name, '/admin/adoption-listings', {
      '/auth/me': {
        id: 1,
        userName: 'admin',
        firstName: 'Admin',
        lastName: 'PetBooker',
        email: 'admin@example.com',
        emailConfirmed: true,
        roles: ['Admin'],
        groups: ['Admin'],
        phone: '',
        serviceProviderId: null,
        providerProfileId: 0,
        preferredLanguage: 'en',
        preferredCurrency: 'RSD',
      },
      '/api/adoption-listings': page([
        listing({ approvalStatus: 0, acceptsRequests: false, moderationFlags: 2 | 16 }),
        listing({
          id: 13,
          title: 'Luna, a gentle two-year-old cat',
          name: 'Luna',
          species: 2,
          approvalStatus: 0,
          acceptsRequests: false,
          moderationFlags: 0,
          listedBy: MARKO,
        }),
      ]),
    });
  });

  // FE-A8: the adoption follow-ups, on the clock above (2026-12-08).
  test('my adoptions, listings to confirm', async ({ page: p }, info) => {
    await shoot(p, 'my-adoptions-confirm', info.project.name, '/community/adoption/mine', {
      '/api/adoption-listings': page([
        // 35 days since the last confirmation: "Still looking for a home?" under the card.
        listing({ isMine: true, openRequestCount: 1, lastConfirmedAt: '2026-11-03T10:00:00Z' }),
        // 54 days: off the public list, "Hidden: confirm it".
        listing({
          id: 13,
          title: 'Rex is looking for a home',
          name: 'Rex',
          sex: 1,
          isMine: true,
          openRequestCount: 0,
          lastConfirmedAt: '2026-10-15T10:00:00Z',
          isUnconfirmed: true,
          acceptsRequests: false,
        }),
      ]),
    });
  });

  test('adoption listing, hidden until confirmed', async ({ page: p }, info) => {
    await shoot(p, 'adoption-detail-stale', info.project.name, '/community/adoption/12', {
      '/api/adoption-listings/12': listing({
        isMine: true,
        openRequestCount: 0,
        lastConfirmedAt: '2026-10-15T10:00:00Z',
        confirmBy: '2026-11-29T10:00:00Z',
        isUnconfirmed: true,
        acceptsRequests: false,
      }),
    });
  });

  test('my adoptions, requests sent without an answer', async ({ page: p }, info) => {
    await shoot(p, 'my-adoptions-sent', info.project.name, '/community/adoption/mine?tab=sent', {
      '/api/adoption-requests': page([
        // Ten days without an answer.
        request({
          status: 0,
          decidedAt: null,
          listerContactReply: null,
          createdAt: '2026-11-28T10:00:00Z',
          adoptionListing: { ...card, status: 0, reservedAt: null },
        }),
        // Paused behind a reservation since 3 December.
        request({
          id: 71,
          status: 0,
          decidedAt: null,
          listerContactReply: null,
          createdAt: '2026-12-01T10:00:00Z',
          adoptionListing: {
            ...card,
            id: 13,
            title: 'Rex is looking for a home',
            name: 'Rex',
            sex: 1,
          },
        }),
      ]),
    });
  });
});

/**
 * Fostering (FE-FO1, backend `docs/community/fostering.md` §5.2): the Foster tab, a foster listing,
 * the form on "a temporary home", and the lister's page while the animal is in a temporary home.
 */
const fosterListing = (over: Record<string, unknown> = {}) =>
  listing({
    id: 21,
    title: 'Maza needs a temporary home',
    name: 'Maza',
    species: 2,
    breed: null,
    size: null,
    situation: 0,
    description:
      'A calm cat who needs a quiet home while her owner is in hospital. Food and vet costs are covered.',
    adopterRequirements: 'A home without dogs, for the weeks of the treatment.',
    purpose: 1,
    fosterWeeks: 8,
    fosterProvides: 3,
    fosterMayAdopt: true,
    ...over,
  });

const FOSTER_LISTINGS = [
  fosterListing(),
  fosterListing({
    id: 22,
    title: 'Čupko needs a place for a few weeks',
    name: 'Čupko',
    species: 1,
    size: 0,
    sex: 1,
    fosterWeeks: 3,
    fosterProvides: 15,
    fosterMayAdopt: false,
    city: 'Belgrade',
    municipality: 'Vračar',
    listedBy: MARKO,
  }),
];

const PROFILE = {
  id: 1,
  userName: 'test_user',
  firstName: 'Test',
  lastName: 'User',
  email: 'test@example.com',
  phone: '+381641234567',
  dateOfBirth: '1990-01-01',
  address: { city: 'Novi Sad' },
};

test.describe('fostering', () => {
  test('foster list', async ({ page: p }, info) => {
    await shoot(
      p,
      'foster-list',
      info.project.name,
      '/community/adoption?purpose=foster',
      { '/api/adoption-listings': page(FOSTER_LISTINGS) },
      { signedIn: false }
    );
  });

  test('foster listing', async ({ page: p }, info) => {
    await shoot(p, 'foster-detail', info.project.name, '/community/adoption/21', {
      '/api/adoption-listings/21': fosterListing(),
    });
  });

  test('foster listing form', async ({ page: p }, info) => {
    await shoot(p, 'foster-new', info.project.name, '/community/adoption/new?purpose=foster', {
      '/api/users/1': PROFILE,
    });
  });

  test('foster listing, staying with the carer', async ({ page: p }, info) => {
    await shoot(p, 'foster-detail-fostered', info.project.name, '/community/adoption/21', {
      '/api/adoption-listings/21': fosterListing({
        isMine: true,
        status: 4,
        acceptsRequests: false,
        stayUntil: '2027-01-24',
        openRequestCount: 0,
        pendingRequestCount: 0,
        lastConfirmedAt: '2026-12-01T10:00:00Z',
        acceptedRequest: { id: 71, status: 5, decidedAt: '2026-12-05T10:00:00Z', requester: MARKO },
      }),
    });
  });
});

/**
 * Fostering's request half (FE-FO2, `fostering.md` §5.2): the offer of a temporary home, the
 * Fostering tab of My adoptions, and a stay's page as its lister and as its carer.
 */
const fosterCard = (over: Record<string, unknown> = {}) => ({
  ...card,
  id: 21,
  title: 'Maza needs a temporary home',
  name: 'Maza',
  species: 2,
  breed: null,
  status: 4,
  reservedAt: null,
  purpose: 1,
  fosterWeeks: 8,
  ...over,
});
const fosterStay = (over: Record<string, unknown> = {}) => ({
  startedOn: '2026-10-17',
  until: '2026-12-12',
  endedAt: null,
  outcome: null,
  endNote: null,
  carerCannotContinueAt: null,
  carerCannotContinueReason: null,
  inProgress: true,
  ...over,
});
/** Maza is with Marko J.; the viewer (Test U.) listed her. */
const stayRequest = (over: Record<string, unknown> = {}) =>
  request({
    id: 71,
    adoptionListingId: 21,
    adoptionListing: fosterCard({ listedBy: member(1, 'Test U.') }),
    status: 5,
    isMine: false,
    isForMyListing: true,
    fosterWeeksOffered: 8,
    message:
      'I work from home in a quiet flat with no other pets, so Maza would have calm company all day.',
    closedAt: '2026-10-17T10:00:00Z',
    stay: fosterStay(),
    ...over,
  });
const FOSTER_SUMMARY = { ...SUMMARY, fosteringNow: 1, fosteredOut: 1, staysEndingSoon: 1 };

test.describe('fostering, the stay', () => {
  test('offer of a temporary home', async ({ page: p }, info) => {
    await shoot(p, 'foster-offer', info.project.name, '/community/adoption/21/request', {
      '/api/adoption-listings/21': fosterListing(),
      '/api/users/1': PROFILE,
    });
  });

  test('my adoptions, fostering', async ({ page: p }, info) => {
    await shoot(
      p,
      'my-adoptions-fostering',
      info.project.name,
      '/community/adoption/mine?tab=fostering',
      {
        '/api/adoption-listings/summary': FOSTER_SUMMARY,
        '/api/adoption-requests': page([
          stayRequest(),
          stayRequest({
            id: 72,
            adoptionListingId: 22,
            adoptionListing: fosterCard({
              id: 22,
              title: 'Čupko needs a place for a few weeks',
              name: 'Čupko',
              species: 1,
              sex: 1,
              city: 'Belgrade',
              listedBy: MARKO,
              fosterWeeks: 3,
            }),
            requester: member(1, 'Test U.'),
            isMine: true,
            isForMyListing: false,
            stay: fosterStay({
              startedOn: '2026-11-10',
              until: '2026-12-01',
              carerCannotContinueAt: '2026-12-02T10:00:00Z',
              carerCannotContinueReason: 'We are moving at the end of the month.',
            }),
          }),
        ]),
      }
    );
  });

  test('a stay, as its lister', async ({ page: p }, info) => {
    await shoot(p, 'foster-stay-lister', info.project.name, '/community/adoption/requests/71', {
      '/api/adoption-requests/71': stayRequest({
        stay: fosterStay({
          carerCannotContinueAt: '2026-12-06T10:00:00Z',
          carerCannotContinueReason: 'My landlord has asked us not to keep a cat after all.',
        }),
      }),
      '/api/adoption-listings/21': fosterListing({
        isMine: true,
        status: 4,
        acceptsRequests: false,
        stayUntil: '2026-12-12',
        openRequestCount: 0,
        pendingRequestCount: 0,
        lastConfirmedAt: '2026-12-01T10:00:00Z',
      }),
    });
  });

  test('a stay, as its carer', async ({ page: p }, info) => {
    await shoot(p, 'foster-stay-carer', info.project.name, '/community/adoption/requests/71', {
      '/api/adoption-requests/71': stayRequest({
        adoptionListing: fosterCard({ listedBy: ANA }),
        requester: member(1, 'Test U.'),
        isMine: true,
        isForMyListing: false,
      }),
      '/api/adoption-listings/21': fosterListing({ status: 4, acceptsRequests: false }),
    });
  });
});

/** 360 px, the narrowest phone the design is checked at (mobile project only). */
test.describe('adoption at 360 px', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  for (const [name, path] of [
    ['adoption-list-360', '/community/adoption'],
    ['adoption-detail-360', '/community/adoption/12'],
    ['adoption-new-360', '/community/adoption/new'],
    ['adoption-request-form-360', '/community/adoption/12/request'],
  ] as const) {
    test(name, async ({ page: p }, info) => {
      test.skip(info.project.name !== 'mobile', 'phone widths only');
      await shoot(p, name, info.project.name, path, {
        '/api/users/1': {
          id: 1,
          userName: 'test_user',
          firstName: 'Test',
          lastName: 'User',
          email: 'test@example.com',
          phone: '+381641234567',
          dateOfBirth: '1990-01-01',
          address: { city: 'Novi Sad' },
        },
      });
    });
  }
});
