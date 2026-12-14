/**
 * The adoption services against the API contract (backend docs/community/adoption-backend.md §6):
 * the query names (the server ignores an unknown key, so a renamed one would return unfiltered
 * rows), the bodies, and what is never sent.
 */
import {
  AdoptionListingView,
  AdoptionSituation,
  countAdoptionListings,
  createAdoptionListing,
  getAdoptionListingsPage,
  getAdoptionSummary,
  updateAdoptionListing,
  withdrawAdoptionListing,
  deleteAdoptionListing,
  type AdoptionListingDraft,
} from '../services/adoption-listings';
import {
  AdoptionRequestView,
  acceptAdoptionRequest,
  createAdoptionRequest,
  declineAdoptionRequest,
  getAdoptionRequestsPage,
  releaseAdoptionRequest,
  withdrawAdoptionRequest,
} from '../services/adoption-requests';
import { SubmissionOrder } from '../services/service-providers';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

const mockUpload = jest.fn(async (files: { uri: string }[], _max?: number) =>
  files.map((f, i) => ({
    id: String(900 + i),
    src: `/files/${f.uri}.jpg`,
    originalName: `${f.uri}.jpg`,
    contentType: 1,
    mimeType: 'image/jpeg',
    sizeBytes: 1,
  }))
);
jest.mock('../services/files', () => ({
  ...jest.requireActual('../services/files'),
  uploadFilesInBatches: (files: { uri: string }[], max?: number) => mockUpload(files, max),
}));

type Call = { url: URL; method: string; body: any };
let calls: Call[] = [];
let respond: () => unknown = () => ({ items: [], totalItems: 0 });

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  respond = () => ({ items: [], totalItems: 0 });
  mockUpload.mockClear();
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify(respond()), { status: 200 });
  }) as unknown as typeof fetch;
});

const last = () => calls[calls.length - 1];
const params = (call: Call) => [...call.url.searchParams.entries()];

describe('listing searches', () => {
  it('sends the public list as given: no View, newest first, one age band and size', async () => {
    await getAdoptionListingsPage({
      species: 1 | 2,
      sex: 2,
      ageBand: 1,
      size: 0,
      city: ' Novi Sad ',
      status: 0,
      order: SubmissionOrder.NewestFirst,
      page: 2,
    });
    expect(last().url.pathname).toBe('/api/adoption-listings');
    expect(params(last())).toEqual([
      ['Species', '3'],
      ['Sex', '2'],
      ['AgeBands', '1'],
      ['Sizes', '0'],
      ['City', 'Novi Sad'],
      ['Status', '0'],
      ['Order', '1'],
      ['Page', '2'],
      ['PerPage', '20'],
    ]);
  });

  it('drops empty filters and sends no Order when none is given (the server reads oldest first)', async () => {
    await getAdoptionListingsPage({ city: '  ', species: 0 });
    expect(params(last())).toEqual([
      ['Page', '1'],
      ['PerPage', '20'],
    ]);
  });

  it('sends the purpose, and the weeks only with the Foster purpose (FE-FO1)', async () => {
    await getAdoptionListingsPage({ purpose: 1, maxFosterWeeks: 12 });
    expect(last().url.searchParams.get('Purpose')).toBe('1');
    expect(last().url.searchParams.get('MaxFosterWeeks')).toBe('12');
    await getAdoptionListingsPage({ purpose: 0, maxFosterWeeks: 12 });
    expect(last().url.searchParams.get('Purpose')).toBe('0');
    expect(last().url.searchParams.has('MaxFosterWeeks')).toBe(false);
  });

  it("asks for the caller's own open listings and the admin's flagged view by name", async () => {
    await getAdoptionListingsPage({ view: AdoptionListingView.Mine, isOpen: true });
    expect(params(last())).toEqual(
      expect.arrayContaining([
        ['View', '1'],
        ['IsOpen', 'true'],
      ])
    );

    await getAdoptionListingsPage({
      view: AdoptionListingView.All,
      flagged: true,
      isOpen: true,
      approvalStatus: undefined,
    });
    expect(params(last())).toEqual(
      expect.arrayContaining([
        ['View', '2'],
        ['Flagged', 'true'],
        ['IsOpen', 'true'],
      ])
    );
    expect(last().url.searchParams.has('ApprovalStatus')).toBe(false);

    await getAdoptionListingsPage({ view: AdoptionListingView.All, approvalStatus: 0 });
    expect(last().url.searchParams.get('ApprovalStatus')).toBe('0');
  });

  it('counts with one row a page', async () => {
    respond = () => ({ items: [], totalItems: 7 });
    expect(await countAdoptionListings({ view: AdoptionListingView.All, approvalStatus: 0 })).toBe(
      7
    );
    expect(last().url.searchParams.get('PerPage')).toBe('1');
    expect(last().url.searchParams.get('Page')).toBe('1');
  });

  it('reads the summary from its own path', async () => {
    respond = () => ({ activeListings: 1 });
    await getAdoptionSummary();
    expect(last().url.pathname).toBe('/api/adoption-listings/summary');
  });
});

const draft = (over: Partial<AdoptionListingDraft> = {}): AdoptionListingDraft => ({
  petId: null,
  title: 'Mila traži dom',
  name: 'Mila',
  species: 1,
  speciesDetail: null,
  breed: null,
  sex: 2,
  birthDate: '2024-03-01',
  isBirthDateEstimated: true,
  availableFrom: null,
  size: 1,
  color: null,
  description: 'A calm dog who loves long walks and children.',
  goodWithChildren: true,
  goodWithDogs: null,
  goodWithCats: null,
  houseTrained: true,
  isVaccinated: true,
  isDewormed: null,
  isSterilized: null,
  isMicrochipped: true,
  healthNotes: null,
  situation: AdoptionSituation.WithOwner,
  city: 'Novi Sad',
  municipality: null,
  adopterRequirements: null,
  purpose: 0,
  fosterWeeks: null,
  fosterProvides: 0,
  fosterMayAdopt: null,
  confirmsAdult: true,
  photosChanged: true,
  photos: [
    { kind: 'local', uri: 'a', sizeBytes: 100, isSelected: false },
    { kind: 'reused', src: '/files/pet.jpg', fileUploadId: 42, isSelected: true },
    { kind: 'local', uri: 'b', sizeBytes: 100, isSelected: false },
  ],
  ...over,
});

describe('listing writes', () => {
  it('uploads only the picked photos, in batches, then posts the set in order', async () => {
    respond = () => ({ id: 5 });
    await createAdoptionListing(draft());

    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockUpload.mock.calls[0][0].map((f) => f.uri)).toEqual(['a', 'b']);
    expect(mockUpload.mock.calls[0][1]).toBe(10 * 1024 * 1024);

    const { method, url, body } = last();
    expect(method).toBe('POST');
    expect(url.pathname).toBe('/api/adoption-listings');
    expect(body.photos).toEqual([
      { id: 0, src: '/files/a.jpg', fileUploadId: 900, isSelected: false, alt: '', name: 'a.jpg' },
      { id: 0, src: '/files/pet.jpg', fileUploadId: 42, isSelected: true, alt: '', name: '' },
      { id: 0, src: '/files/b.jpg', fileUploadId: 901, isSelected: false, alt: '', name: 'b.jpg' },
    ]);
  });

  it('sends no owner and nothing the server sets', async () => {
    respond = () => ({ id: 5 });
    await createAdoptionListing(draft());
    const { body } = last();
    for (const key of [
      'userId',
      'ageBand',
      'approvalStatus',
      'status',
      'foundHoldUntil',
      'moderationFlags',
      'takenDown',
      'photosChanged',
      'id',
    ]) {
      expect(body).not.toHaveProperty(key);
    }
    expect(body.confirmsAdult).toBe(true);
  });

  it('sends a foster listing with its purpose and details (FE-FO1)', async () => {
    respond = () => ({ id: 6 });
    await createAdoptionListing(
      draft({ purpose: 1, fosterWeeks: 6, fosterProvides: 3, fosterMayAdopt: true })
    );
    expect(last().body).toMatchObject({
      purpose: 1,
      fosterWeeks: 6,
      fosterProvides: 3,
      fosterMayAdopt: true,
    });
  });

  it('makes exactly one photo the cover: the first one marked, else the first', async () => {
    respond = () => ({ id: 5 });
    await createAdoptionListing(
      draft({
        photos: [
          { kind: 'reused', src: '/1', fileUploadId: 1, isSelected: false },
          { kind: 'reused', src: '/2', fileUploadId: 2, isSelected: false },
        ],
      })
    );
    expect(last().body.photos.map((p: any) => p.isSelected)).toEqual([true, false]);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('keeps unchanged photos out of an update, and keeps a kept photo its own row', async () => {
    respond = () => ({ id: 5 });
    await updateAdoptionListing(5, draft({ photosChanged: false }));
    expect(last().method).toBe('PUT');
    expect(last().url.pathname).toBe('/api/adoption-listings/5');
    expect(last().body.photos).toEqual([]);
    expect(mockUpload).not.toHaveBeenCalled();

    await updateAdoptionListing(
      5,
      draft({
        photos: [
          {
            kind: 'kept',
            isSelected: true,
            photo: {
              id: 77,
              src: '/files/k.jpg',
              fileUploadId: 3,
              isSelected: false,
              alt: 'Mila',
              name: 'k.jpg',
            },
          },
        ],
      })
    );
    expect(last().body.photos).toEqual([
      {
        id: 77,
        src: '/files/k.jpg',
        fileUploadId: 3,
        isSelected: true,
        alt: 'Mila',
        name: 'k.jpg',
      },
    ]);
  });

  it('withdraws with an empty body and deletes by id', async () => {
    respond = () => ({ id: 5 });
    await withdrawAdoptionListing(5);
    expect(last()).toMatchObject({ method: 'POST', body: {} });
    expect(last().url.pathname).toBe('/api/adoption-listings/5/withdraw');

    await deleteAdoptionListing(5);
    expect(last().method).toBe('DELETE');
    expect(last().url.pathname).toBe('/api/adoption-listings/5');
  });
});

describe('requests', () => {
  it('lists sent or received requests by name', async () => {
    await getAdoptionRequestsPage({
      view: AdoptionRequestView.Received,
      isOpen: true,
      adoptionListingId: 5,
    });
    expect(last().url.pathname).toBe('/api/adoption-requests');
    expect(params(last())).toEqual([
      ['View', '1'],
      ['IsOpen', 'true'],
      ['AdoptionListingId', '5'],
      ['Page', '1'],
      ['PerPage', '20'],
    ]);
  });

  it('sends a request without an agreement version (the server sets it)', async () => {
    respond = () => ({ id: 9 });
    await createAdoptionRequest({
      adoptionListingId: 5,
      message: 'We have a fenced yard and work from home.',
      city: 'Novi Sad',
      housingType: 1,
      yardType: 2,
      isRenting: false,
      landlordAllowsPets: null,
      hasChildren: true,
      hasOtherPets: false,
      otherPetsDetails: null,
      experience: null,
      hoursAlonePerDay: 2,
      fosterWeeksOffered: null,
      requesterContact: '+381 64 123 45 67',
      confirmsAdult: true,
      acceptsAgreement: false,
    });
    expect(last().method).toBe('POST');
    expect(last().body).not.toHaveProperty('agreementVersion');
    expect(last().body.acceptsAgreement).toBe(false);
  });

  it('posts each action to its route, an optional reason trimmed or null', async () => {
    respond = () => ({ id: 9 });
    await acceptAdoptionRequest(9, '  +381 64 123 45 67 ');
    expect(last().url.pathname).toBe('/api/adoption-requests/9/accept');
    expect(last().body).toEqual({ contactReply: '+381 64 123 45 67' });

    await declineAdoptionRequest(9, '   ');
    expect(last().url.pathname).toBe('/api/adoption-requests/9/decline');
    expect(last().body).toEqual({ reason: null });

    await releaseAdoptionRequest(9, ' We moved. ');
    expect(last().body).toEqual({ reason: 'We moved.' });

    await withdrawAdoptionRequest(9);
    expect(last().url.pathname).toBe('/api/adoption-requests/9/withdraw');
    expect(last().body).toEqual({});
  });
});
