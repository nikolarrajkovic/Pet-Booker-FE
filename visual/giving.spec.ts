import { test, expect, type Page } from '@playwright/test';
import { signIn, mockApi, open } from './mock-api';

/**
 * The giving pledge (FE-G1; backend `docs/community/fostering.md` §4): the public page with the
 * pledge shown, and the admins' ledger. The clock is fixed, because the ledger form's calendar and
 * the dates read against today.
 */

const NOW = new Date('2026-12-13T10:00:00');

const page = (items: unknown[]) => ({
  items,
  totalItems: items.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
});

const GIVING = {
  shown: true,
  percentOfRevenue: 5,
  since: '2026-11-01',
  totalGiven: 70500,
  entryCount: 3,
  currency: 'RSD',
  byPurpose: [
    { purpose: 0, total: 40000, count: 1 },
    { purpose: 1, total: 18000, count: 1 },
    { purpose: 2, total: 12500, count: 1 },
  ],
  latest: [
    {
      id: 3,
      givenOn: '2026-12-05',
      organisationName: 'Udruženje Šapa',
      amount: 12500,
      purpose: 2,
      note: 'Baths and a groom for six dogs before the winter.',
    },
    {
      id: 2,
      givenOn: '2026-11-20',
      organisationName: 'Prihvatilište Niš',
      amount: 18000,
      purpose: 1,
      note: null,
    },
    {
      id: 1,
      givenOn: '2026-11-10',
      organisationName: 'Prihvatilište Novi Sad',
      amount: 40000,
      purpose: 0,
      note: 'Vaccines for twelve puppies.',
    },
  ],
};

const ledgerRow = (id: number, entry: (typeof GIVING.latest)[number]) => ({
  id,
  givenOn: entry.givenOn,
  organisationName: entry.organisationName,
  amountRsd: entry.amount,
  purpose: entry.purpose,
  note: entry.note,
  createdByUserId: 1,
  createdAt: `${entry.givenOn}T10:00:00Z`,
  updatedAt: `${entry.givenOn}T10:00:00Z`,
});

const ADMIN_ME = {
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
};

async function shoot(
  pageObj: Page,
  name: string,
  projectName: string,
  path: string,
  overrides: Record<string, unknown> = {}
) {
  await pageObj.clock.setFixedTime(NOW);
  await signIn(pageObj);
  await mockApi(pageObj, { '/api/community/giving': GIVING, ...overrides });
  await open(pageObj, path);
  await expect(pageObj).toHaveScreenshot(`${name}-${projectName}.png`, { fullPage: true });
}

test.describe('giving', () => {
  test('the giving page', async ({ page: p }, info) => {
    await shoot(p, 'community-giving', info.project.name, '/community/giving');
  });

  test('the admin ledger', async ({ page: p }, info) => {
    await shoot(p, 'admin-giving', info.project.name, '/admin/giving', {
      '/auth/me': ADMIN_ME,
      '/api/community-giving-entries': page(GIVING.latest.map((e) => ledgerRow(e.id, e))),
    });
  });
});
