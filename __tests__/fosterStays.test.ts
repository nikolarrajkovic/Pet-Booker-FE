import { listingFixture, requestFixture } from './adoptionFixtures';
import { translate, tEnumLabel } from '../i18n';
import { pluralForm } from '../i18n/plural';
import en from '../i18n/en';
import sr from '../i18n/sr';
import ru from '../i18n/ru';
import {
  AdoptionListingPurpose,
  AdoptionListingStatus,
  FosterEndOutcome,
} from '../services/adoption-listings';
import {
  AdoptionRequestStatus,
  AdoptionRequestView,
  carerCannotContinue,
  endFosterStay,
  extendFosterStay,
  getAdoptionRequestsPage,
  type AdoptionRequestDto,
  type FosterStayDto,
} from '../services/adoption-requests';
import {
  addWeeks,
  isAdoptedRequest,
  isFosterRequest,
  maxExtensionWeeks,
  requestStatusLabel,
  stayActionsFor,
  stayRole,
  stayTiming,
} from '../screens/adoption-screen/fosterStay';
import { EMPTY_REQUEST_FORM, toRequestWrite } from '../screens/adoption-screen/requestForm';
import { validateRequest } from '../screens/adoption-screen/requestValidation';
import { adoptionTileTarget } from '../screens/adoption-screen/useAdoptionCounts';

/**
 * Fostering's request half in the app (FE-FO2, backend docs/community/fostering.md §5.2): the
 * offer of a temporary home, the stay's routes, its rules (timing, the extension ceiling, who may
 * do what), the stay's label, the hub's target, and the stay texts' wording rules.
 */

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

const TODAY = '2026-12-14';

const locale = (lang: 'en' | 'sr' | 'ru' = 'en') => ({
  t: (key: string, params?: Record<string, string | number>) => translate(lang, key as any, params),
  tPlural: (n: number, keys: Record<string, string>, params?: Record<string, string | number>) =>
    translate(lang, keys[pluralForm(lang, n)] as any, { n, ...params }),
  tEnum: (name: string, v: number | null | undefined, fallback?: string) =>
    tEnumLabel(lang, name as any, v, fallback),
});

const stay = (over: Partial<FosterStayDto> = {}): FosterStayDto => ({
  startedOn: '2026-11-01',
  until: '2026-12-20',
  endedAt: null,
  outcome: null,
  endNote: null,
  carerCannotContinueAt: null,
  carerCannotContinueReason: null,
  inProgress: true,
  ...over,
});

/** A stay in progress on a Fostered listing, as its lister reads it. */
const stayRequest = (over: Partial<AdoptionRequestDto> = {}): AdoptionRequestDto => {
  const base = requestFixture({ status: AdoptionRequestStatus.Completed, stay: stay() });
  return {
    ...base,
    adoptionListing: {
      ...base.adoptionListing,
      purpose: AdoptionListingPurpose.Foster,
      fosterWeeks: 6,
      status: AdoptionListingStatus.Fostered,
    },
    ...over,
  };
};

type Call = { url: URL; method: string; body: any };
let calls: Call[] = [];

// The request logger writes each response after the call resolves: let it finish, quietly.
const realLog = console.log;
beforeAll(() => {
  console.log = () => {};
});
afterEach(() => new Promise((resolve) => setTimeout(resolve, 0)));
afterAll(() => {
  console.log = realLog;
});

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify({ id: 9, items: [], totalItems: 0 }), { status: 200 });
  }) as unknown as typeof fetch;
});
const last = () => calls[calls.length - 1];

describe('the stay routes', () => {
  it('asks for the stays without "open", which would leave every stay out', async () => {
    await getAdoptionRequestsPage({ view: AdoptionRequestView.Stays, isOpen: true });
    expect([...last().url.searchParams.entries()]).toEqual([
      ['View', '3'],
      ['Page', '1'],
      ['PerPage', '20'],
    ]);
  });

  it('extends, ends and says "I can’t continue" on the stay’s routes, texts trimmed', async () => {
    await extendFosterStay(70, 4);
    expect(last().method).toBe('POST');
    expect(last().url.pathname).toBe('/api/adoption-requests/70/extend-foster');
    expect(last().body).toEqual({ weeks: 4 });

    await endFosterStay(70, { outcome: FosterEndOutcome.Returned, relist: true, note: '  ' });
    expect(last().url.pathname).toBe('/api/adoption-requests/70/end-foster');
    expect(last().body).toEqual({ outcome: 0, relist: true, note: null });

    await endFosterStay(70, {
      outcome: FosterEndOutcome.KeptByCarer,
      relist: false,
      note: ' Hvala! ',
    });
    expect(last().body).toEqual({ outcome: 1, relist: false, note: 'Hvala!' });

    await carerCannotContinue(70, '  We are moving abroad.  ');
    expect(last().url.pathname).toBe('/api/adoption-requests/70/cannot-continue');
    expect(last().body).toEqual({ reason: 'We are moving abroad.' });
  });
});

describe('the offer of a temporary home', () => {
  const user = { phone: '+381 63 555 0101', email: 'marko@example.rs' };
  const filled = {
    ...EMPTY_REQUEST_FORM,
    message: 'We have a quiet flat and I work from home every day.',
    city: 'Novi Sad',
    housingType: 0,
    yardType: 0,
    isRenting: false,
    hasChildren: false,
    hasOtherPets: false,
    hoursAlone: '2',
    contact: { kind: 'phone' as const, other: '' },
    confirmsAdult: true,
  };

  it('asks for 1 to 52 weeks and never for the agreement’s consent', () => {
    const options = { consentShown: true, user, foster: true };
    expect(validateRequest({ ...filled, fosterWeeks: '' }, options).fosterWeeks).toBe(
      'adoption.errFosterWeeksOffered'
    );
    expect(validateRequest({ ...filled, fosterWeeks: '0' }, options).fosterWeeks).toBeDefined();
    expect(validateRequest({ ...filled, fosterWeeks: '53' }, options).fosterWeeks).toBeDefined();
    expect(validateRequest({ ...filled, fosterWeeks: '8' }, options)).toEqual({});
  });

  it('asks an adoption request nothing about weeks, and still for the consent', () => {
    const errors = validateRequest(filled, { consentShown: true, user });
    expect(errors.fosterWeeks).toBeUndefined();
    expect(errors.acceptsAgreement).toBe('agreement.consentError');
  });

  it('sends the weeks with an offer and no consent; none with an adoption request', () => {
    const values = { ...filled, fosterWeeks: '8', acceptsAgreement: true };
    const offer = toRequestWrite(values, 12, { consentShown: true, user, foster: true });
    expect(offer.fosterWeeksOffered).toBe(8);
    expect(offer.acceptsAgreement).toBe(false);

    const adoption = toRequestWrite(values, 12, { consentShown: true, user });
    expect(adoption.fosterWeeksOffered).toBeNull();
    expect(adoption.acceptsAgreement).toBe(true);
  });
});

describe('a stay', () => {
  it('is an offer on a foster listing; each side has its role', () => {
    expect(isFosterRequest(stayRequest())).toBe(true);
    expect(isFosterRequest(requestFixture())).toBe(false);
    expect(stayRole(stayRequest())).toBe('lister');
    expect(stayRole(stayRequest({ isMine: true, isForMyListing: false }))).toBe('carer');
    expect(stayRole(stayRequest({ isMine: false, isForMyListing: false }))).toBe('observer');
  });

  it('counts the days to its end, and says when the end has passed', () => {
    expect(stayTiming('2026-12-20', TODAY)).toEqual({ kind: 'endsIn', days: 6 });
    expect(stayTiming(TODAY, TODAY)).toEqual({ kind: 'endsToday' });
    expect(stayTiming('2026-12-10', TODAY)).toEqual({ kind: 'overdue', days: 4 });
    expect(stayTiming('soon', TODAY)).toBeNull();
  });

  it('extends by at most 26 weeks, and never past 52 weeks from the move-in', () => {
    expect(addWeeks('2026-12-20', 2)).toBe('2027-01-03');
    expect(maxExtensionWeeks({ startedOn: '2026-11-01', until: '2026-12-13' })).toBe(26);
    // 46 weeks in already: 6 weeks are left of the 52.
    expect(maxExtensionWeeks({ startedOn: '2026-01-01', until: addWeeks('2026-01-01', 46)! })).toBe(
      6
    );
    expect(maxExtensionWeeks({ startedOn: '2026-01-01', until: addWeeks('2026-01-01', 52)! })).toBe(
      0
    );
  });

  it('lets the lister extend and end it, and the carer say once that they can’t continue', () => {
    const lister = stayActionsFor(stayRequest(), TODAY, {
      fosterMayAdopt: false,
      foundHoldUntil: null,
    });
    expect(lister).toMatchObject({
      extend: true,
      end: true,
      keepOffered: false,
      cannotContinue: false,
    });

    const carer = stayRequest({ isMine: true, isForMyListing: false });
    expect(stayActionsFor(carer, TODAY)).toMatchObject({
      extend: false,
      end: false,
      cannotContinue: true,
    });
    const told = { ...carer, stay: stay({ carerCannotContinueAt: '2026-12-10T10:00:00Z' }) };
    expect(stayActionsFor(told, TODAY).cannotContinue).toBe(false);

    const admin = stayRequest({ isMine: false, isForMyListing: false });
    expect(stayActionsFor(admin, TODAY)).toMatchObject({
      extend: false,
      end: false,
      cannotContinue: false,
    });
  });

  it('offers nothing once the stay has ended', () => {
    const ended = stayRequest({
      status: AdoptionRequestStatus.Ended,
      stay: stay({ inProgress: false, endedAt: '2026-12-12T10:00:00Z', outcome: 0 }),
    });
    expect(stayActionsFor(ended, TODAY)).toMatchObject({
      extend: false,
      end: false,
      cannotContinue: false,
    });
  });

  it('offers "the carer keeps it" where the listing allows it, held by a found animal’s date', () => {
    const request = stayRequest();
    expect(
      stayActionsFor(request, TODAY, { fosterMayAdopt: true, foundHoldUntil: null })
    ).toMatchObject({
      keepOffered: true,
      keepBlocked: null,
    });
    expect(
      stayActionsFor(request, TODAY, { fosterMayAdopt: true, foundHoldUntil: '2026-12-20' })
        .keepBlocked
    ).toEqual({ reason: 'foundHold', until: '2026-12-20' });
    expect(
      stayActionsFor({ ...request, requester: null }, TODAY, {
        fosterMayAdopt: true,
        foundHoldUntil: null,
      }).keepBlocked
    ).toEqual({ reason: 'carerAccountClosed' });
  });

  it('reads as a stay in progress, and as an adoption only once the carer keeps the animal', () => {
    expect(requestStatusLabel(locale(), stayRequest())).toBe('Stay in progress');
    const kept = stayRequest({
      stay: stay({ inProgress: false, outcome: FosterEndOutcome.KeptByCarer }),
    });
    expect(requestStatusLabel(locale(), kept)).toBe('Completed');
    expect(isAdoptedRequest(stayRequest())).toBe(false);
    expect(isAdoptedRequest(kept)).toBe(true);
    expect(isAdoptedRequest(requestFixture({ status: AdoptionRequestStatus.Completed }))).toBe(
      true
    );
    expect(
      requestStatusLabel(locale(), stayRequest({ status: 6, stay: stay({ inProgress: false }) }))
    ).toBe('Stay ended');
  });
});

describe('the Community hub’s adoption card', () => {
  it('opens the stays that end soon after the requests waiting for an answer', () => {
    expect(adoptionTileTarget({ receivedPending: 1, sentAccepted: 1, staysEndingSoon: 1 })).toEqual(
      {
        name: 'MyAdoptions',
        params: { tab: 'received' },
      }
    );
    expect(adoptionTileTarget({ receivedPending: 0, sentAccepted: 1, staysEndingSoon: 2 })).toEqual(
      {
        name: 'MyAdoptions',
        params: { tab: 'fostering' },
      }
    );
    expect(adoptionTileTarget({ receivedPending: 0, sentAccepted: 1, staysEndingSoon: 0 })).toEqual(
      {
        name: 'MyAdoptions',
        params: { tab: 'sent' },
      }
    );
  });
});

describe('the stay texts', () => {
  // A stay is a temporary home: never "udomljavanje" / "пристройство" (backend
  // CommunityTerminologyTests), except where a text speaks of the adoption a stay can end in.
  const stayKeys = (dict: Record<string, any>) =>
    Object.entries(dict.adoption as Record<string, string>).filter(
      ([key]) =>
        /^(stay|extend|endStay|endHow|endReturned|endRelist|endNote|endKeep[A-Z]|cannotContinue|onlyListerEnds|tabFostering|emptyStays|offer|fosterOffer|acceptOffer|declineOffer|withdrawOffer)/.test(
          key
        ) || /Foster$/.test(key)
    );

  it('never call a stay an adoption, in Serbian or Russian', () => {
    expect(stayKeys(sr).filter(([, text]) => /udomlj/i.test(text))).toEqual([]);
    expect(stayKeys(ru).filter(([, text]) => /пристро/i.test(text))).toEqual([]);
  });

  it('exist in every language', () => {
    const keys = stayKeys(en).map(([key]) => key);
    expect(keys.length).toBeGreaterThan(60);
    for (const dict of [sr, ru]) {
      const adoption = dict.adoption as Record<string, string>;
      expect(keys.filter((key) => !adoption[key]?.trim())).toEqual([]);
    }
  });
});

it('keeps the fixture a plain adoption listing', () => {
  // The other suites' fixtures stay adoption listings: a foster one is built here on purpose.
  expect(listingFixture().purpose).toBe(AdoptionListingPurpose.Adoption);
});
