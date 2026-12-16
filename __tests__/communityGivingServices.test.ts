/**
 * The giving pledge's services and rules (FE-G1), against the API contract in the backend's
 * docs/community/fostering.md "Changes in BE-G1": the paths, the bodies, the admin form's
 * pre-checks, the addresses, and the cache fan-out from the ledger to the public page.
 */
import { getStateFromPath } from '@react-navigation/native';
import { linking } from '../navigation/linking';
import { isGuestPath } from '../navigation/pendingDeepLink';
import {
  createCommunityGivingEntry,
  deleteCommunityGivingEntry,
  getCommunityGiving,
  getCommunityGivingEntriesPage,
  updateCommunityGivingEntry,
} from '../services/community-giving';
import { clearCache, fetchInto, cacheKey, invalidate, peek } from '../services/cache';
import {
  EMPTY_GIVING_FORM,
  givingFormFromEntry,
  parseGivingAmount,
  toGivingWrite,
  validateGivingEntry,
} from '../screens/admin-giving-screen/givingEntryForm';
import { formatPercent } from '../screens/community-giving-screen/givingFormat';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

type Call = { url: URL; method: string; body: any };
let calls: Call[] = [];
let respond: () => unknown = () => ({ items: [], totalItems: 0 });

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  respond = () => ({ items: [], totalItems: 0 });
  clearCache();
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return init?.method === 'DELETE'
      ? new Response(null, { status: 204 })
      : new Response(JSON.stringify(respond()), { status: 200 });
  }) as unknown as typeof fetch;
});

const last = () => calls[calls.length - 1];
const entry = {
  givenOn: '2026-12-10',
  organisationName: '  Udruženje Šapa ',
  amountRsd: 12500.5,
  purpose: 0,
  note: '   ',
};

describe('services', () => {
  it('reads the public page at /api/community/giving', async () => {
    respond = () => ({ shown: false });
    await getCommunityGiving();
    expect(last().url.pathname).toBe('/api/community/giving');
    expect(last().method).toBe('GET');
  });

  it('pages the ledger by name', async () => {
    await getCommunityGivingEntriesPage(2);
    expect(last().url.pathname).toBe('/api/community-giving-entries');
    expect([...last().url.searchParams.entries()]).toEqual([
      ['Page', '2'],
      ['PerPage', '20'],
    ]);
  });

  it('records a gift trimmed, a blank note as none, never a writer', async () => {
    await createCommunityGivingEntry(entry);
    expect(last().method).toBe('POST');
    expect(last().url.pathname).toBe('/api/community-giving-entries');
    expect(last().body).toEqual({
      givenOn: '2026-12-10',
      organisationName: 'Udruženje Šapa',
      amountRsd: 12500.5,
      purpose: 0,
      note: null,
    });
  });

  it('corrects one by id and removes one', async () => {
    await updateCommunityGivingEntry(7, { ...entry, note: ' Vakcine ' });
    expect(last()).toMatchObject({ method: 'PUT', body: { id: 7, note: 'Vakcine' } });
    expect(last().url.pathname).toBe('/api/community-giving-entries/7');
    await deleteCommunityGivingEntry(7);
    expect(last()).toMatchObject({ method: 'DELETE' });
    expect(last().url.pathname).toBe('/api/community-giving-entries/7');
  });

  it('refreshes the giving page when the ledger changes', async () => {
    const key = cacheKey(['community', 'giving']);
    await fetchInto(key, async () => ({ shown: true }));
    expect(peek(key)?.stale).toBeFalsy();
    invalidate('community-giving-entries');
    expect(peek(key)?.stale).toBe(true);
  });
});

describe('the admin form', () => {
  const TODAY = '2026-12-13';
  const filled = {
    givenOn: '2026-12-10',
    organisationName: ' Prihvatilište ',
    amount: '12 500,50',
    purpose: 2,
    note: ' Kupanje ',
  };

  it('reads an amount with a decimal comma or dot and spaces, and refuses anything else', () => {
    expect(parseGivingAmount('12 500,50')).toBe(12500.5);
    expect(parseGivingAmount('12500.5')).toBe(12500.5);
    expect(parseGivingAmount('12,500.50')).toBe(12500.5);
    expect(parseGivingAmount('100')).toBe(100);
    expect(parseGivingAmount('')).toBeNull();
    expect(parseGivingAmount('abc')).toBeNull();
    // The app's one amount parser (services/amount.ts): a dot before three digits groups thousands.
    expect(parseGivingAmount('1.234,5')).toBe(1234.5);
    expect(parseGivingAmount('-5')).toBeNull();
    expect(parseGivingAmount('1.239')).toBe(1239);
    expect(parseGivingAmount('1.2391')).toBeNull();
  });

  it('names every missing or wrong field, as the server would', () => {
    expect(validateGivingEntry(EMPTY_GIVING_FORM, TODAY)).toEqual({
      givenOn: 'giving.errDay',
      organisationName: 'giving.errOrganisation',
      amount: 'giving.errAmount',
      purpose: 'giving.errPurpose',
    });
    expect(validateGivingEntry({ ...filled, givenOn: '2026-12-14' }, TODAY)).toEqual({
      givenOn: 'giving.errDay',
    });
    expect(validateGivingEntry({ ...filled, amount: '0' }, TODAY)).toEqual({
      amount: 'giving.errAmount',
    });
    expect(validateGivingEntry({ ...filled, amount: '100000000.01' }, TODAY)).toEqual({
      amount: 'giving.errAmountMax',
    });
    expect(validateGivingEntry({ ...filled, organisationName: 'a'.repeat(201) }, TODAY)).toEqual({
      organisationName: 'giving.errOrganisation',
    });
    expect(validateGivingEntry({ ...filled, note: 'b'.repeat(501) }, TODAY)).toEqual({
      note: 'giving.errNote',
    });
    expect(validateGivingEntry(filled, TODAY)).toEqual({});
  });

  it('sends what the admin typed, and takes an entry back for an edit', () => {
    expect(toGivingWrite(filled)).toEqual({
      givenOn: '2026-12-10',
      organisationName: 'Prihvatilište',
      amountRsd: 12500.5,
      purpose: 2,
      note: 'Kupanje',
    });
    expect(
      givingFormFromEntry({
        id: 4,
        givenOn: '2026-11-02',
        organisationName: 'Šapa',
        amountRsd: 4000,
        purpose: 1,
        note: null,
        createdByUserId: 1,
        createdAt: '',
        updatedAt: '',
      })
    ).toEqual({
      givenOn: '2026-11-02',
      organisationName: 'Šapa',
      amount: '4000',
      purpose: 1,
      note: '',
    });
  });
});

it('words the percentage without trailing zeros', () => {
  expect(formatPercent(5)).toBe('5');
  expect(formatPercent(2.5)).toMatch(/^2[.,]5$/);
  expect(formatPercent(null)).toBe('');
});

describe('addresses', () => {
  const leaf = (path: string) => {
    const state = getStateFromPath(path, linking.config!) as any;
    return state.routes[state.routes.length - 1];
  };

  it('opens the giving page for anyone and the ledger for admins', () => {
    expect(leaf('community/giving').name).toBe('CommunityGiving');
    expect(leaf('admin/giving').name).toBe('AdminGiving');
    expect(isGuestPath('community/giving')).toBe(true);
    expect(isGuestPath('admin/giving')).toBe(false);
  });
});
