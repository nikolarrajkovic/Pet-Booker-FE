import { listingFixture } from './adoptionFixtures';
import { AdoptionListingStatus } from '../services/adoption-listings';
import { canApprove, canDecline, mustTakeDown } from '../screens/adoption-screen/listingModeration';
import { flagLabels } from '../screens/adoption-screen/components/ModerationFlagChips';
import { listingToModerationItem } from '../screens/admin-adoption-listings-screen/listingToModerationItem';

/** An admin's decisions on a listing (backend docs/community/adoption-frontend.md §6.3.7, A3). */

const { translate, tEnumLabel } = jest.requireActual('../i18n');
const { pluralForm } = jest.requireActual('../i18n/plural');
const locale = {
  t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
  tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
    translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
  tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
  language: 'en',
} as any;

const pending = (over = {}) =>
  listingFixture({ approvalStatus: 0, acceptsRequests: false, ...over });

describe('which decisions a listing takes', () => {
  it('approves a Pending or Declined open listing, never an approved or taken-down one', () => {
    expect(canApprove(pending())).toBe(true);
    expect(canApprove(pending({ approvalStatus: 2 }))).toBe(true);
    expect(canApprove(listingFixture())).toBe(false);
    expect(canApprove(pending({ approvalStatus: 2, takenDown: true }))).toBe(false);
    expect(canApprove(pending({ status: AdoptionListingStatus.Withdrawn }))).toBe(false);
  });

  it('declines anything not yet taken down', () => {
    expect(canDecline(listingFixture())).toBe(true);
    expect(canDecline(pending({ takenDown: true }))).toBe(false);
  });

  it('allows only a takedown with open requests, once declined, or once closed', () => {
    expect(mustTakeDown(pending({ openRequestCount: 0 }))).toBe(false);
    expect(mustTakeDown(listingFixture({ openRequestCount: 0 }))).toBe(false);
    expect(mustTakeDown(listingFixture({ openRequestCount: 2 }))).toBe(true);
    expect(mustTakeDown(pending({ approvalStatus: 2 }))).toBe(true);
    expect(mustTakeDown(listingFixture({ status: AdoptionListingStatus.Adopted }))).toBe(true);
  });
});

describe('flag labels', () => {
  it('names each known bit, and an unknown one once as "Flagged"', () => {
    expect(flagLabels(locale.tEnum, 'Flagged', 1 | 16)).toEqual(['Sale terms', 'Not microchipped']);
    expect(flagLabels(locale.tEnum, 'Flagged', 2 | 64 | 128)).toEqual([
      'Contact details',
      'Flagged',
    ]);
    expect(flagLabels(locale.tEnum, 'Flagged', null)).toEqual([]);
  });
});

describe('a listing as the queue shows it', () => {
  it('reads the animal, the flags, the lister and the decisions', () => {
    const item = listingToModerationItem(
      locale,
      pending({ moderationFlags: 2, municipality: 'Liman' }),
      '2026-12-06'
    );
    expect(item).toMatchObject({
      title: 'Mila traži dom',
      kind: 'Dog · Mešanac',
      flags: ['Contact details'],
      lister: 'Ana P.',
      city: 'Novi Sad, Liman',
      status: 'pending',
      isPublic: false,
      canApprove: true,
      canDecline: true,
      takenDownOn: null,
    });
    expect(item.facts).toContain('Female');
  });

  it('names a closed account and a takedown date', () => {
    const item = listingToModerationItem(
      locale,
      pending({
        listedBy: null,
        takenDown: true,
        approvalStatus: 2,
        takenDownAt: '2026-12-04T10:00:00Z',
      }),
      '2026-12-06'
    );
    expect(item.lister).toBe('Deleted member');
    expect(item.takenDownOn).toBe('Dec 4, 2026');
    expect(item.canDecline).toBe(false);
  });
});
