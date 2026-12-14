import { Ionicons } from '@expo/vector-icons';
import type { TranslationKey } from '../i18n';
import { isCommunityAreaShown, type CommunityArea } from './communityAreas';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * Which section of the sidebar an item belongs to.
 *
 * `primary` is the set the **mobile tab bar** shows — the app's top-level destinations. The other
 * groups exist only in the web design: on a phone they are reached through the Profile, Partner
 * Hub and Community screens, which is fine when navigation is a 5-icon bar, and pointless when
 * there is a whole column of space for them.
 */
export type NavGroup = 'primary' | 'community' | 'manage' | 'partner' | 'admin';

export type NavItem = {
  /** The route to navigate to, and the one that marks this item selected. */
  route: string;
  /**
   * True when the route lives inside `MainTabs` rather than the root stack. The two need
   * different `navigate` calls from the sidebar (which sits at the root), and conflating them is
   * how a sidebar link silently no-ops.
   */
  isTab?: boolean;
  params?: Record<string, unknown>;
  labelKey: TranslationKey;
  icon: IoniconName;
  group: NavGroup;
  /**
   * Role gate. Absent means everyone signed in sees it.
   *
   * `user` means "this account has a Domain.User behind it" — i.e. NOT a managed ProviderProfile.
   * Those accounts are a business login with no user row, so every user-scoped command
   * (SearchPets, the notification-settings CRUD, the personal booking list) answers 401 for them.
   * Offering the destination anyway produced a screen whose only content was the raw backend
   * text "Missing permission for command 'SearchPets'."
   */
  requires?: 'partner' | 'admin' | 'user' | 'consumer';
  /**
   * A Community item. Adoption and forum items hide in a public build without a support address
   * (`navigation/communityAreas.ts`); `'hub'` (the Community tab, the hub, the admin's Reports and
   * Giving) and health always show.
   */
  community?: CommunityArea | 'hub';
  /**
   * A primary item the phone bar drops first when the account would get more than `MAX_TABS`; the
   * Profile menu then lists it instead (phone design only). The sidebar always shows it.
   */
  optionalTab?: boolean;
  /** Subtitle of the Profile-menu tile an `optionalTab` item becomes when the bar drops it. */
  menuSubtitleKey?: TranslationKey;
  /**
   * Shown to guests although it needs an account: a guest's press asks them to sign in, then
   * opens the item (its path is held by `navigation/pendingDeepLink`).
   */
  guestSignIn?: boolean;
};

/** The most tabs the phone bar shows (WEB_LAYOUT.md: 3–5). */
export const MAX_TABS = 5;

/**
 * Every navigation destination in the app, in one list.
 *
 * **This is the single source of truth for both designs.** `components/shared/TabBar.tsx` (the
 * phone's bottom bar) takes the `primary` items; `components/layout/SideNav.tsx` (the web
 * sidebar) takes all of them. Before this list existed the two would have been separate arrays,
 * and a destination added to one would have been missing from the other — silently, since neither
 * design is visible while you are looking at the other.
 *
 * Order within a group is the order rendered.
 */
export const NAV_ITEMS: NavItem[] = [
  // ── Primary — the tab bar on mobile, the top of the sidebar on web ──────────────────────────
  {
    route: 'Home',
    isTab: true,
    labelKey: 'tabs.home',
    icon: 'home',
    group: 'primary',
    requires: 'consumer',
  },
  {
    route: 'Search',
    isTab: true,
    // Clearing both filters is what makes the tab mean "start a fresh search" rather than
    // "reopen the last one" — carried over from the phone tab bar, which has always done this.
    params: { serviceType: undefined, category: undefined },
    labelKey: 'tabs.search',
    icon: 'search',
    group: 'primary',
    requires: 'consumer',
  },
  {
    // Hidden until a Community area is live. The first tab dropped when an account would have six
    // (an admin who is also a partner): it then sits in the Profile menu (B22).
    route: 'Community',
    isTab: true,
    labelKey: 'tabs.community',
    icon: 'earth-outline',
    group: 'primary',
    requires: 'consumer',
    community: 'hub',
    optionalTab: true,
    menuSubtitleKey: 'community.subtitle',
  },
  {
    route: 'PartnerHub',
    isTab: true,
    labelKey: 'tabs.partner',
    icon: 'briefcase-outline',
    group: 'primary',
    requires: 'partner',
  },
  {
    route: 'AdminDashboard',
    isTab: true,
    labelKey: 'tabs.admin',
    icon: 'shield-checkmark-outline',
    group: 'primary',
    requires: 'admin',
  },
  { route: 'Profile', isTab: true, labelKey: 'tabs.profile', icon: 'person', group: 'primary' },

  // ── Community — one item per area, each hidden until its area is live ──────────────────────
  {
    route: 'AdoptionList',
    labelKey: 'adoption.title',
    icon: 'heart-outline',
    group: 'community',
    requires: 'consumer',
    community: 'adoption',
  },
  {
    // Private to the pet's owner, so it needs a user row; a guest still sees it and is asked to
    // sign in, then lands on it.
    route: 'HealthRecords',
    labelKey: 'health.title',
    icon: 'medkit-outline',
    group: 'community',
    requires: 'user',
    community: 'health',
    guestSignIn: true,
  },
  {
    route: 'Forum',
    labelKey: 'forum.title',
    icon: 'chatbox-ellipses-outline',
    group: 'community',
    requires: 'consumer',
    community: 'forum',
  },

  // ── Manage — the Profile menu, promoted to real navigation on web ───────────────────────────
  {
    route: 'MyBookings',
    labelKey: 'profile.bookings',
    icon: 'calendar-outline',
    group: 'manage',
    requires: 'user',
  },
  {
    route: 'MyGroupRequests',
    labelKey: 'groupRequest.navMine',
    icon: 'people-outline',
    group: 'manage',
    requires: 'user',
  },
  {
    route: 'MyPets',
    labelKey: 'profile.pets',
    icon: 'paw-outline',
    group: 'manage',
    requires: 'user',
  },
  { route: 'Messages', labelKey: 'messages.title', icon: 'chatbubbles-outline', group: 'manage' },
  {
    route: 'Notifications',
    labelKey: 'profile.notifications',
    icon: 'notifications-outline',
    group: 'manage',
  },
  { route: 'Settings', labelKey: 'profile.settings', icon: 'settings-outline', group: 'manage' },

  // ── Partner — the Partner Hub quick actions ─────────────────────────────────────────────────
  {
    route: 'MySchedule',
    labelKey: 'partnerHub.mySchedule',
    icon: 'today-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'NewRequests',
    labelKey: 'partnerHub.requests',
    icon: 'file-tray-full-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'GroupRequests',
    labelKey: 'groupRequest.navInbox',
    icon: 'people-circle-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'MyServices',
    labelKey: 'partnerHub.myServices',
    icon: 'pricetags-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'Promotions',
    labelKey: 'partnerHub.promotions',
    icon: 'megaphone-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'BusinessProfile',
    labelKey: 'businessProfile.title',
    icon: 'storefront-outline',
    group: 'partner',
    requires: 'partner',
  },
  {
    route: 'TimeOff',
    labelKey: 'timeOff.title',
    icon: 'moon-outline',
    group: 'partner',
    requires: 'partner',
  },

  // ── Admin — the Admin Dashboard quick actions ───────────────────────────────────────────────
  {
    route: 'AdminNewRequests',
    labelKey: 'admin.newRequests',
    icon: 'documents-outline',
    group: 'admin',
    requires: 'admin',
  },
  {
    route: 'AdminPartners',
    labelKey: 'admin.partners',
    icon: 'people-outline',
    group: 'admin',
    requires: 'admin',
  },
  {
    route: 'AdminReviews',
    labelKey: 'admin.reviews',
    icon: 'star-outline',
    group: 'admin',
    requires: 'admin',
  },
  {
    route: 'AdminAdoptionListings',
    labelKey: 'admin.adoptionListings',
    icon: 'heart-half-outline',
    group: 'admin',
    requires: 'admin',
    community: 'adoption',
  },
  {
    route: 'AdminContentReports',
    labelKey: 'admin.reportsTitle',
    icon: 'flag-outline',
    group: 'admin',
    requires: 'admin',
    community: 'hub',
  },
  {
    // The giving ledger (FE-G1): with the other Community admin items, once any area is live.
    route: 'AdminGiving',
    labelKey: 'giving.adminTitle',
    icon: 'gift-outline',
    group: 'admin',
    requires: 'admin',
    community: 'hub',
  },
  {
    route: 'AdminBookings',
    labelKey: 'adminBookings.title',
    icon: 'calendar-outline',
    group: 'admin',
    requires: 'admin',
  },
  {
    route: 'AdminCustomers',
    labelKey: 'adminCustomers.title',
    icon: 'person-circle-outline',
    group: 'admin',
    requires: 'admin',
  },
  {
    route: 'AdminPayments',
    labelKey: 'adminPayments.title',
    icon: 'card-outline',
    group: 'admin',
    requires: 'admin',
  },
];

/** Heading rendered above each sidebar group. `primary` needs none — it sits under the logo. */
export const GROUP_LABEL_KEYS: Record<Exclude<NavGroup, 'primary'>, TranslationKey> = {
  community: 'nav.community',
  manage: 'nav.manage',
  partner: 'nav.partner',
  admin: 'nav.admin',
};

/** Render order of the headed groups; a test pins that it names every key of GROUP_LABEL_KEYS. */
export const SECONDARY_GROUP_ORDER = ['community', 'manage', 'partner', 'admin'] as const;

/**
 * A Community item shows unless its area is hidden in this build (adoption and the forum, in a
 * public build without a support address; `navigation/communityAreas.ts`). The hub always shows.
 */
const isLive = (item: NavItem) =>
  item.community === undefined || item.community === 'hub' || isCommunityAreaShown(item.community);

export type NavRoles = {
  isPartner: boolean;
  isAdmin: boolean;
  /**
   * True for a managed ProviderProfile session — a business login with no `Domain.User` behind
   * it. Straight from `useAuth().isProviderProfile`. Defaults to false so existing callers (and
   * tests) keep their previous behaviour.
   */
  isProviderProfile?: boolean;
  /**
   * Signed out (app review G7): a guest browses Home and Search, and Profile is where they sign
   * in. Everything else needs an account.
   */
  isGuest?: boolean;
};

/** The items a given account may see, in list order. */
export function visibleNavItems({
  isPartner,
  isAdmin,
  isProviderProfile = false,
  isGuest = false,
}: NavRoles): NavItem[] {
  if (isGuest) {
    // A guest browses the public pages: the primary ones, the public Community areas, and the
    // items that ask them to sign in first (Health records).
    return NAV_ITEMS.filter(
      (item) =>
        isLive(item) &&
        (item.group === 'primary' || item.group === 'community') &&
        (item.requires === undefined || item.requires === 'consumer' || item.guestSignIn === true)
    );
  }
  // A managed ProviderProfile has no user row, so both user-scoped destinations and the consumer
  // browse surface are unusable for it — every one of those endpoints answers 401. Admins keep
  // everything: the seeded admin is a real user and uses those screens.
  const hasUserRow = !isProviderProfile;
  const canBook = !isProviderProfile;

  return NAV_ITEMS.filter((item) => {
    if (!isLive(item)) return false;
    switch (item.requires) {
      case undefined:
        return true;
      case 'partner':
        return isPartner;
      case 'admin':
        return isAdmin;
      case 'user':
        return hasUserRow;
      case 'consumer':
        return canBook;
      default:
        return true;
    }
  });
}

/** The primary destinations this account may see — the top of the sidebar. */
export function primaryNavItems(roles: NavRoles): NavItem[] {
  return visibleNavItems(roles).filter((item) => item.group === 'primary');
}

/**
 * The phone bar's tabs: the primary destinations, cut to `MAX_TABS` (B22). An account that would
 * get more (an admin who is also a partner, once Community is live) loses its `optionalTab` items
 * first; those move to the Profile menu (`droppedTabItems`). The sidebar is not budgeted.
 */
export function tabBarItems(roles: NavRoles): NavItem[] {
  const primary = primaryNavItems(roles);
  if (primary.length <= MAX_TABS) return primary;
  const kept = primary.filter((item) => !item.optionalTab);
  if (kept.length > MAX_TABS && __DEV__) {
    console.warn(`The tab bar has ${kept.length} required tabs; only ${MAX_TABS} fit.`);
  }
  return kept.slice(0, MAX_TABS);
}

/** Primary destinations the phone bar had no room for: the Profile menu lists them instead. */
export function droppedTabItems(roles: NavRoles): NavItem[] {
  const shown = new Set(tabBarItems(roles).map((item) => item.route));
  return primaryNavItems(roles).filter((item) => !shown.has(item.route));
}

/** The sidebar's non-primary sections, in render order, with empty groups dropped. */
export function secondaryNavGroups(
  roles: NavRoles
): { group: Exclude<NavGroup, 'primary'>; items: NavItem[] }[] {
  const visible = visibleNavItems(roles);
  return SECONDARY_GROUP_ORDER.map((group) => ({
    group,
    items: visible.filter((item) => item.group === group),
  })).filter(({ items }) => items.length > 0);
}

/**
 * Screens that are not themselves nav items, mapped to the item that should look selected while
 * they are open: a listing's page keeps "Adoption" highlighted in the sidebar. Each Community
 * feature's screens are listed here up front so later PRs only add the screens.
 */
export const NAV_PARENTS: Record<string, string> = {
  AdoptionListingDetail: 'AdoptionList',
  CreateAdoptionListing: 'AdoptionList',
  EditAdoptionListing: 'AdoptionList',
  RequestAdoption: 'AdoptionList',
  MyAdoptions: 'AdoptionList',
  AdoptionRequestDetail: 'AdoptionList',
  AdoptionAgreement: 'AdoptionList',
  CommunityGiving: 'Community',
  PetHealth: 'HealthRecords',
  PetHealthRecordDetail: 'HealthRecords',
  AddPetHealthRecord: 'HealthRecords',
  EditPetHealthRecord: 'HealthRecords',
  EditPetHealthProfile: 'HealthRecords',
  ForumTopic: 'Forum',
  CreateForumTopic: 'Forum',
  EditForumTopic: 'Forum',
  BlockedUsers: 'Settings',
};

/** The nav item a route selects: its parent's for a child screen, its own otherwise. */
export function navSelectionRoute(route?: string): string | undefined {
  return route === undefined ? undefined : (NAV_PARENTS[route] ?? route);
}
