/**
 * The navigation model with the Community section (backend docs/community/foundations.md §6.2–6.3,
 * §6.9): which items each account sees per live area, the phone's tab budget (B22), parent
 * selection for child screens, and a guest's press on an item that needs an account.
 */

let mockLiveAreas: string[] = [];
jest.mock('../navigation/communityFeatures', () => ({
  isCommunityLive: (area?: string) =>
    area ? mockLiveAreas.includes(area) : mockLiveAreas.length > 0,
}));

const mockNavigateFromOutside = jest.fn();
jest.mock('../navigation/navigationRef', () => ({
  navigationRef: { isReady: () => true },
  navigateFromOutside: (...args: unknown[]) => mockNavigateFromOutside(...args),
  resetFromOutside: jest.fn(),
}));

import {
  GROUP_LABEL_KEYS,
  MAX_TABS,
  NAV_ITEMS,
  SECONDARY_GROUP_ORDER,
  droppedTabItems,
  navSelectionRoute,
  primaryNavItems,
  secondaryNavGroups,
  tabBarItems,
  visibleNavItems,
  type NavRoles,
} from '../navigation/navItems';
import { navItemPath, pressNavItem } from '../navigation/navigateToNavItem';
import { takePendingDeepLink } from '../navigation/pendingDeepLink';

const ALL = ['adoption', 'health', 'forum'];

const user: NavRoles = { isPartner: false, isAdmin: false };
const partner: NavRoles = { isPartner: true, isAdmin: false };
const admin: NavRoles = { isPartner: false, isAdmin: true };
const adminPartner: NavRoles = { isPartner: true, isAdmin: true };
const business: NavRoles = { isPartner: true, isAdmin: false, isProviderProfile: true };
const guest: NavRoles = { isPartner: false, isAdmin: false, isGuest: true };

const routes = (items: { route: string }[]) => items.map((item) => item.route);
const communityGroup = (roles: NavRoles) =>
  secondaryNavGroups(roles).find((g) => g.group === 'community')?.items ?? [];

beforeEach(() => {
  mockLiveAreas = [];
  mockNavigateFromOutside.mockClear();
  takePendingDeepLink();
});

describe('while no Community area is live', () => {
  it.each([
    ['user', user],
    ['partner', partner],
    ['admin', admin],
    ['admin who is a partner', adminPartner],
    ['business login', business],
    ['guest', guest],
  ])('a %s sees no Community tab, group or item', (_name, roles) => {
    const visible = routes(visibleNavItems(roles));
    expect(visible).not.toContain('Community');
    expect(visible).not.toContain('AdoptionList');
    expect(visible).not.toContain('HealthRecords');
    expect(visible).not.toContain('Forum');
    expect(communityGroup(roles)).toEqual([]);
  });

  it('keeps the phone bar exactly as it was', () => {
    expect(routes(tabBarItems(user))).toEqual(['Home', 'Search', 'Profile']);
    expect(routes(tabBarItems(adminPartner))).toEqual([
      'Home',
      'Search',
      'PartnerHub',
      'AdminDashboard',
      'Profile',
    ]);
    expect(droppedTabItems(adminPartner)).toEqual([]);
  });
});

describe('with every area live (§6.3)', () => {
  beforeEach(() => {
    mockLiveAreas = ALL;
  });

  it.each([
    ['user', user, ['Home', 'Search', 'Community', 'Profile']],
    ['partner', partner, ['Home', 'Search', 'Community', 'PartnerHub', 'Profile']],
    ['admin', admin, ['Home', 'Search', 'Community', 'AdminDashboard', 'Profile']],
    ['business login', business, ['PartnerHub', 'Profile']],
    ['guest', guest, ['Home', 'Search', 'Community', 'Profile']],
  ])('a %s gets the primary items of the design', (_name, roles, expected) => {
    expect(routes(primaryNavItems(roles))).toEqual(expected);
  });

  it.each([
    ['user', user, ['AdoptionList', 'HealthRecords', 'Forum']],
    ['partner', partner, ['AdoptionList', 'HealthRecords', 'Forum']],
    ['admin', admin, ['AdoptionList', 'HealthRecords', 'Forum']],
    ['guest', guest, ['AdoptionList', 'HealthRecords', 'Forum']],
    ['business login', business, []],
  ])('a %s gets the Community group of the design', (_name, roles, expected) => {
    expect(routes(communityGroup(roles))).toEqual(expected);
  });

  it('shows the Community group first among the headed groups', () => {
    expect(secondaryNavGroups(admin).map((g) => g.group)).toEqual(['community', 'manage', 'admin']);
  });

  it('gives a guest Health records only as a sign-in item', () => {
    const health = visibleNavItems(guest).find((item) => item.route === 'HealthRecords');
    expect(health?.guestSignIn).toBe(true);
    // Nothing else a guest cannot open slips into their list.
    expect(routes(visibleNavItems(guest))).not.toContain('MyBookings');
  });
});

describe('each area shows on its own', () => {
  it.each([
    ['adoption', 'AdoptionList'],
    ['health', 'HealthRecords'],
    ['forum', 'Forum'],
  ])('only %s live shows the tab and only its item', (area, route) => {
    mockLiveAreas = [area];
    expect(routes(primaryNavItems(user))).toContain('Community');
    expect(routes(communityGroup(user))).toEqual([route]);
  });
});

describe('the phone tab budget (B22)', () => {
  beforeEach(() => {
    mockLiveAreas = ALL;
  });

  it(`never shows more than ${MAX_TABS} tabs`, () => {
    for (const roles of [user, partner, admin, adminPartner, business, guest]) {
      expect(tabBarItems(roles).length).toBeLessThanOrEqual(MAX_TABS);
    }
  });

  it('drops Community, not a required tab, for an admin who is also a partner', () => {
    expect(routes(tabBarItems(adminPartner))).toEqual([
      'Home',
      'Search',
      'PartnerHub',
      'AdminDashboard',
      'Profile',
    ]);
    expect(routes(droppedTabItems(adminPartner))).toEqual(['Community']);
    // The sidebar is not budgeted.
    expect(routes(primaryNavItems(adminPartner))).toContain('Community');
  });

  it('keeps Community as a tab for a partner', () => {
    expect(routes(tabBarItems(partner))).toContain('Community');
    expect(droppedTabItems(partner)).toEqual([]);
  });

  it('gives a dropped tab a Profile-menu subtitle', () => {
    for (const item of droppedTabItems(adminPartner)) expect(item.menuSubtitleKey).toBeTruthy();
  });
});

describe('the groups and parents', () => {
  it('orders every headed group that has a label', () => {
    expect([...SECONDARY_GROUP_ORDER].sort()).toEqual(Object.keys(GROUP_LABEL_KEYS).sort());
  });

  it('selects the area item on its child screens', () => {
    expect(navSelectionRoute('AdoptionListingDetail')).toBe('AdoptionList');
    expect(navSelectionRoute('PetHealthRecordDetail')).toBe('HealthRecords');
    expect(navSelectionRoute('ForumTopic')).toBe('Forum');
    expect(navSelectionRoute('BlockedUsers')).toBe('Settings');
    expect(navSelectionRoute('Home')).toBe('Home');
    expect(navSelectionRoute(undefined)).toBeUndefined();
  });

  it('marks every Community item with its area', () => {
    for (const item of NAV_ITEMS.filter((i) => i.group === 'community')) {
      expect(item.community).toBeDefined();
    }
  });
});

describe('a guest pressing an item that needs an account', () => {
  it('remembers the item and opens sign-in', () => {
    mockLiveAreas = ALL;
    const health = visibleNavItems(guest).find((item) => item.route === 'HealthRecords')!;

    pressNavItem(health, undefined, true);

    expect(mockNavigateFromOutside).toHaveBeenCalledWith('Login');
    expect(takePendingDeepLink()).toBe(navItemPath(health)!.replace(/^\/+/, ''));
  });

  it('navigates a signed-in press as usual', () => {
    mockLiveAreas = ALL;
    const community = primaryNavItems(user).find((item) => item.route === 'Community')!;

    pressNavItem(community, undefined, false);

    expect(mockNavigateFromOutside).toHaveBeenCalledWith('MainTabs', {
      screen: 'Community',
      params: undefined,
    });
    expect(takePendingDeepLink()).toBeNull();
  });
});

describe('adoption moderation for admins (FE-A4)', () => {
  const adminGroup = (roles: NavRoles) =>
    secondaryNavGroups(roles).find((g) => g.group === 'admin')?.items ?? [];

  it('lists Adoption listings after Reviews only while adoption is live', () => {
    expect(routes(adminGroup(admin))).not.toContain('AdminAdoptionListings');

    mockLiveAreas = ['adoption'];
    const items = routes(adminGroup(admin));
    expect(items.indexOf('AdminAdoptionListings')).toBe(items.indexOf('AdminReviews') + 1);
    expect(routes(visibleNavItems(user))).not.toContain('AdminAdoptionListings');
  });
});

describe('the reports queue for admins (FE-M2)', () => {
  const adminGroup = (roles: NavRoles) =>
    secondaryNavGroups(roles).find((g) => g.group === 'admin')?.items ?? [];

  it('lists Reports once any Community area is live, admins only', () => {
    expect(routes(adminGroup(admin))).not.toContain('AdminContentReports');
    mockLiveAreas = ['forum'];
    expect(routes(adminGroup(admin))).toContain('AdminContentReports');
    expect(routes(visibleNavItems(user))).not.toContain('AdminContentReports');
  });
});
