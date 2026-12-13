import { getPathFromState as defaultGetPathFromState } from '@react-navigation/native';
import type { LinkingOptions } from '@react-navigation/native';
import type { ServiceDto } from '../services/services';

/**
 * URL scheme for the app.
 *
 * On web this is what makes the address bar mean something: without it every screen shared the
 * single URL `/`, so the browser Back button left the app instead of going back a screen, a
 * refresh dumped you on Home, and no page could be bookmarked or shared. On native the same
 * config powers `petbooker://` deep links (the scheme is declared in app.json).
 *
 * ## What is mapped, and what deliberately isn't
 *
 * A screen only gets a path if arriving at it **cold** — a refresh, a pasted link — produces
 * something sensible. That means the screen needs either no params, optional ones, or an id it can
 * refetch from.
 *
 * Screens driven by an in-flight object are left out on purpose: `ReviewBooking` carries a
 * half-built booking, `AddEditService` an unsaved draft, `ApplicationReview` the application being
 * moderated. A URL cannot carry any of that, so giving them a path would trade a harmless "refresh
 * goes Home" for a crash on reload. Unmapped screens don't change the address bar —
 * `getPathFromState` below keeps the last mapped screen's URL (React Navigation's default used to
 * write `/ReviewBooking?service=[object Object]&appointments=[object Object]`). `BookService`
 * is mapped: it needs only the service, which it can fetch by id.
 *
 * The exception worth having is the pair users actually link to: a service and a booking, both
 * identified by an id the screen can fetch. See ServiceDetailScreen, which accepts either the
 * whole service (fast path from a list) or just `serviceId` (deep link).
 */
type NavState = Parameters<typeof defaultGetPathFromState>[0];

/**
 * The state with any unmapped screens on top of the root stack left out, so their URL is the last
 * mapped screen's. Nested navigators (the tabs) are all mapped, so only the root needs trimming.
 */
function withoutUnmappedScreens(state: NavState, mapped: ReadonlySet<string>): NavState {
  let routes = state.routes;
  let index = state.index ?? routes.length - 1;
  while (index > 0 && !mapped.has(routes[index].name)) {
    routes = routes.slice(0, index);
    index -= 1;
  }
  return routes === state.routes ? state : ({ ...state, routes, index } as NavState);
}

export const linking: LinkingOptions<ReactNavigation.RootParamList> = {
  // Static, so this module pulls in no runtime dependency. `petbooker://` is the scheme declared
  // in app.json. Expo's own `Linking.createURL('/')` would additionally cover the `exp://` URL
  // Expo Go uses in development — add it here (and depend on `expo-linking`) if native deep links
  // need to be exercised from Expo Go; on web, prefixes are not consulted at all.
  prefixes: ['petbooker://'],
  config: {
    screens: {
      // ── Tabs ──────────────────────────────────────────────────────────────────────────────
      // Nested under the tab navigator, so Home owns the root path.
      MainTabs: {
        screens: {
          Home: '',
          Search: 'search',
          // The Community hub. Its areas' pages live under it (`community/adoption`, …), added
          // by each area's PRs.
          Community: 'community',
          PartnerHub: 'partner',
          AdminDashboard: 'admin',
          Profile: 'profile',
        },
      },

      // ── Deep-linkable detail pages ────────────────────────────────────────────────────────
      // Both take an id and refetch, so a pasted link rebuilds the page from scratch.
      // `parse` is required: a path segment arrives as a string, and both screens compare
      // their id numerically.
      ServiceDetail: {
        path: 'services/:serviceId',
        parse: { serviceId: Number },
        stringify: {
          serviceId: (id: number) => String(id),
          // The in-memory head start (see serviceDetailParams) stays out of the address bar:
          // getPathFromState drops a param that stringifies to 'undefined'. Left in, it rendered
          // as `?service=[object Object]`, which a reload then parsed back as that string.
          service: () => 'undefined',
        },
      },
      // A provider's public page by id, opened from a service's provider card. Same shape as
      // ServiceDetail: the optional view model is a head start and stays out of the URL.
      ProviderDetail: {
        path: 'providers/:providerId',
        parse: { providerId: Number },
        stringify: {
          providerId: (id: number) => String(id),
          provider: () => 'undefined',
        },
      },
      // The booking form for one service. The service object is a head start from ServiceDetail;
      // opened from this URL the screen fetches it by id, so a reload resumes the form.
      BookService: {
        path: 'services/:serviceId/book',
        parse: { serviceId: Number },
        stringify: { serviceId: (id: number) => String(id), service: () => 'undefined' },
      },
      BookingDetails: {
        path: 'bookings/:bookingId',
        parse: { bookingId: Number },
        stringify: { bookingId: (id: number) => String(id) },
      },

      // ── Account ───────────────────────────────────────────────────────────────────────────
      MyPets: 'pets',
      // `fromAdoptionListingId`: "Add to My Pets" after an adoption (FE-A5), a number on reload.
      AddPet: { path: 'pets/new', parse: { fromAdoptionListingId: Number } },
      // Editing has an address of its own. It used to be AddPet with the whole pet as a param,
      // which read `/pets/new?pet=[object Object]` and came back from a reload as that string —
      // an empty form. The pet's values are a head start from My Pets and stay out of the URL;
      // opened from it, the screen loads the pet by id.
      EditPet: {
        path: 'pets/:petId/edit',
        parse: { petId: Number },
        stringify: { petId: (id: number | string) => String(id), pet: () => 'undefined' },
      },
      // Health records (Community, backend docs/community/health-records.md §6.1). Signed in only:
      // a guest's cold load is held and opened after sign-in (not in GUEST_PATH).
      HealthRecords: 'community/health',
      PetHealth: {
        path: 'pets/:petId/health',
        parse: { petId: Number },
        stringify: { petId: (id: number | string) => String(id) },
      },
      PetHealthRecordDetail: {
        path: 'pets/:petId/health/:recordId',
        parse: { petId: Number, recordId: Number },
        stringify: {
          petId: (id: number | string) => String(id),
          recordId: (id: number | string) => String(id),
          record: () => 'undefined',
        },
      },
      // The record form (FE-H2). `new` is a static segment, so it wins over `:recordId` above.
      AddPetHealthRecord: {
        path: 'pets/:petId/health/new',
        parse: { petId: Number, type: Number, followUpOf: Number },
        stringify: { petId: (id: number | string) => String(id) },
      },
      EditPetHealthRecord: {
        path: 'pets/:petId/health/:recordId/edit',
        parse: { petId: Number, recordId: Number },
        stringify: {
          petId: (id: number | string) => String(id),
          recordId: (id: number | string) => String(id),
          record: () => 'undefined',
        },
      },
      MyBookings: 'bookings',
      // Group requests ("ask several providers"). The create form's browse-filter hand-off is a
      // convenience, not an address: opened from a URL it simply starts unfiltered.
      MyGroupRequests: 'group-requests',
      // Opened from Search/Home with the browse state in memory. The type is the part worth a
      // URL; the filter set is an object, which in the query string read "[object Object]" and
      // came back on reload as that string — so it stays out (a reload starts a fresh form), and
      // the type parses back to the number the screen compares chips against.
      CreateGroupRequest: {
        path: 'group-requests/new',
        parse: { serviceType: Number },
        stringify: { filters: () => 'undefined', priceTouched: () => 'undefined' },
      },
      Account: 'account',
      ChangePassword: 'account/password',
      ChangeEmail: 'account/email',
      Settings: 'settings',
      BlockedUsers: 'settings/blocked-users',
      Notifications: 'notifications',
      NotificationSettings: 'notifications/settings',

      // The inbox takes no params; a thread is addressed by its conversation id, which
      // ChatScreen refetches — so both survive a cold load, per the rule above. The
      // provider-id entry (from ServiceDetail / a booking card) is deliberately NOT mapped:
      // it is a get-or-create instruction, not an address.
      Messages: 'messages',
      Chat: {
        path: 'messages/:conversationId',
        parse: { conversationId: Number },
        stringify: { conversationId: (id: number) => String(id) },
      },

      // ── Becoming / being a partner ────────────────────────────────────────────────────────
      BecomePartner: 'become-partner',
      PartnerApplication: 'become-partner/apply',
      MySchedule: 'partner/schedule',
      MyServices: 'partner/services',
      BusinessProfile: 'partner/profile',
      NewRequests: 'partner/requests',
      GroupRequests: 'partner/group-requests',
      Promotions: 'partner/promotions',
      CreatePromotion: 'partner/promotions/new',
      LiveSession: 'partner/live-session',

      // ── Admin ─────────────────────────────────────────────────────────────────────────────
      AdminNewRequests: 'admin/requests',
      AdminPartners: 'admin/partners',
      AdminReviews: 'admin/reviews',
      AdminContentReports: 'admin/reports',
      AdminAdoptionListings: 'admin/adoption-listings',
      // The giving ledger (Community FE-G1).
      AdminGiving: 'admin/giving',
      AdminAddPartner: 'admin/partners/new',
      // A partner's admin page has its own address (finding 41); the list row rides along as a
      // head start and stays out of the URL.
      PartnerDetails: {
        path: 'admin/partners/:partnerId',
        parse: { partnerId: Number },
        stringify: { partnerId: (id: number | string) => String(id), partner: () => 'undefined' },
      },
      AdminBookings: 'admin/bookings',
      AdminCustomers: 'admin/customers',
      AdminPayments: 'admin/payments',
      AdminCustomerDetails: {
        path: 'admin/customers/:userId',
        parse: { userId: Number },
        stringify: { userId: (id: number) => String(id), user: () => 'undefined' },
      },
      TimeOff: 'partner/time-off',

      // ── Signed out ────────────────────────────────────────────────────────────────────────
      // Registered alongside the rest: only one of the two stacks is mounted at a time, and
      // React Navigation matches whichever screens exist.
      Login: 'login',
      Register: 'register',
      VerifyEmail: 'verify-email',
      ForgotPassword: 'forgot-password',
      // A managed partner's invite email links here with the set-password token.
      AcceptInvite: 'accept-invite',
      // Readable signed in or out: /legal/terms, /legal/privacy.
      Legal: 'legal/:doc',
      // The adoption agreement (Community), readable signed in or out; `?lang=sr|en|ru` keeps the
      // language. A static path, so it never reads as a listing id under community/adoption.
      AdoptionAgreement: 'community/adoption/agreement',
      // The giving pledge (Community FE-G1), readable signed in or out.
      CommunityGiving: 'community/giving',
      // Adoption (Community), readable signed out. The static paths (agreement, and later new,
      // mine, requests) win over :listingId; the listing rides along as a head start and stays
      // out of the address.
      AdoptionList: 'community/adoption',
      // The listing form (FE-A3), signed in only. `fromPetId` starts from one of the member's
      // pets, `fromListingId` is "List again"; both are ids, so they survive a reload.
      CreateAdoptionListing: {
        path: 'community/adoption/new',
        parse: { fromPetId: Number, fromListingId: Number },
      },
      EditAdoptionListing: {
        path: 'community/adoption/:listingId/edit',
        parse: { listingId: Number },
        stringify: {
          listingId: (id: number | string) => String(id),
          listing: () => 'undefined',
        },
      },
      // Requests (FE-A5), signed in only. `mine` and `requests/:id` are static segments, so they
      // win over :listingId; `tab` and `closed` ride as the query string.
      MyAdoptions: {
        path: 'community/adoption/mine',
        parse: { listingId: Number },
      },
      AdoptionRequestDetail: {
        path: 'community/adoption/requests/:requestId',
        parse: { requestId: Number },
        stringify: {
          requestId: (id: number | string) => String(id),
          request: () => 'undefined',
        },
      },
      RequestAdoption: {
        path: 'community/adoption/:listingId/request',
        parse: { listingId: Number },
        stringify: {
          listingId: (id: number | string) => String(id),
          listing: () => 'undefined',
        },
      },
      AdoptionListingDetail: {
        path: 'community/adoption/:listingId',
        parse: { listingId: Number },
        stringify: {
          listingId: (id: number | string) => String(id),
          listing: () => 'undefined',
        },
      },
      // The forum (Community, FE-F1), readable signed out. `community/forum/new` is a static
      // segment, so it wins over :topicId; the category and My topics ride as the query string,
      // and the topic rides along as a head start kept out of the address.
      Forum: {
        path: 'community/forum',
        parse: { category: Number },
      },
      CreateForumTopic: {
        path: 'community/forum/new',
        parse: { category: Number },
      },
      EditForumTopic: {
        path: 'community/forum/:topicId/edit',
        parse: { topicId: Number },
        stringify: {
          topicId: (id: number | string) => String(id),
          topic: () => 'undefined',
        },
      },
      ForumTopic: {
        path: 'community/forum/:topicId',
        parse: { topicId: Number },
        stringify: {
          topicId: (id: number | string) => String(id),
          topic: () => 'undefined',
        },
      },
      Help: 'help',
      PaymentMethods: 'account/payment-methods',
    },
  },
};

// Root screens with a path of their own; anything else keeps the URL of the screen beneath it.
const MAPPED_SCREENS: ReadonlySet<string> = new Set(Object.keys(linking.config?.screens ?? {}));

linking.getPathFromState = (state, options) =>
  defaultGetPathFromState(withoutUnmappedScreens(state, MAPPED_SCREENS), options);

/**
 * Params for opening a service from a list. The id is what the URL (and a reload) needs; the
 * service itself lets the screen render before its fetch lands. Every list used to pass only the
 * service, so the address bar read `/services/undefined` and a reload or a shared link broke.
 */
/**
 * `date` ("YYYY-MM-DD") is the day a search was filtered to. It rides along to the booking form,
 * which opens on it — searching "tomorrow" and then picking tomorrow again in the calendar was the
 * booking flow asking for something it had already been told.
 */
export const serviceDetailParams = (service: ServiceDto, date?: string | null) => ({
  serviceId: service.id,
  service,
  ...(date ? { date } : {}),
});
