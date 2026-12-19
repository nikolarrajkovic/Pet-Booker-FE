# Project layout

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Project Layout


```
services/           # All API calls and storage utilities
  http.ts           # apiFetch + apiAuthFetch + getApiBaseUrl + parseApiError + getErrorMessage + extractPageItems + registerSessionExpiredHandler
  auth.ts           # Auth endpoints including token refresh
  session.ts        # THE token renewal — one refresh in flight for REST, hubs and restore (see Sessions)
  jwt.ts            # Reads exp/iat claims (bookkeeping only, never trusted for authorization)
  token-storage.ts  # Token persistence; expiry from each token's JWT exp
  enums.ts          # Enum/lookup data
  pets.ts           # Pet CRUD (get/create/update/delete) + bulk photo upload
  files.ts          # File/image upload utilities
  service-providers.ts  # ServiceProviderDto, ProviderViewModel, providerToViewModel, resolveImageUrl, getServiceProviders, getServiceProvider, createServiceProvider
  services.ts       # ServiceDto, getServices, getService, createService, updateService, deleteService
  service-schedules.ts  # ServiceScheduleDto CRUD + clearServiceSchedules — per-day working hours ride on the service write; this is only the "switch every day off" escape hatch
  reviews.ts        # ReviewDto, getReviews, createReview
  bookings.ts       # BookingDto, BookingViewModel, bookingToViewModel, get/create/cancel/delete + state/status enums. `toBookingLocation` builds a booking's or quote's `location`: a saved address (the profile's home address, offered on the booking form) is linked by id, a map-picked one goes inline
  pending-profile.ts # Sign-up's optional profile photo, held on the device (keyed by email) until the account's first sign-in, when AuthContext.signIn uploads it (only a signed-in account can upload). The required home address is NOT here: it goes with `registerUser` and the server holds it until the confirmation creates the profile, so it works on any device (feedback 2026-10-26). An address is kept here only when "Verify instead" finishes an earlier sign-up, and is applied only if the profile ends up with none
  payment-methods.ts  # PaymentMethodDto, getPaymentMethods, createPaymentMethod, deletePaymentMethod
  admin.ts          # Admin-only actions: approve/declineServiceProvider, approve/declineCertificate
  service-discounts.ts  # ServiceDiscountDto, DiscountType (0=Percent,1=Fixed), getServiceDiscounts, create/update/deleteServiceDiscount, endOfDayIso. Server-enforced coherence (422 otherwise): Percent needs percentAmount in (0,100] (amount may repeat it); Fixed needs amount>0 and percentAmount=null; applyTo must be strictly AFTER applyFrom. `toWritableDiscount` enforces all three on the way out — write through these functions, never a hand-built body. Powers the Promotions "offer" create/edit flow.
  notifications.ts  # UserNotificationSettingsDto (incl. preferredLanguage + preferredCurrency — display prefs; payments stay RSD), getNotificationSettings, saveNotificationSettings, defaultNotificationSettings (notification PREFERENCES)
  app-notifications.ts  # AppNotificationDto, NotificationType (0–52; 52 = BookingChangedBySupport; Community has 53–73 reserved, backend docs/community/README.md §5.3), notificationTypeFromName, getAppNotifications, getInboxNotificationsPage, getUnreadNotificationCount, markNotificationRead, markAllNotificationsRead, notificationPayload/pushNotificationPayload, notificationBookingId (in-app notification INBOX)
  service-addons.ts # Helpers over a service's `additionalServices`. Each extra is one KIND from a preset list (`AdditionalServiceKind` flags in services.ts, feedback 2026-10-26): partners pick a kind in the editor; there is no name field at all. **Show an extra or a bill line with `addonLabel(tEnum, x)`** (the kind's translation, `enums.additionalServiceKind`). **Each type of service offers its own kinds**, published by the API on `/enums` (`serviceProviderType[].additionalServiceKinds`, its `AdditionalServiceKinds.AllowedFor`, which the validators enforce) and read with `offeredKindsMask(enums.serviceProviderType, type)` → `kindsForType`/`kindFitsType`: the editor's menu lists only those, and a type change that strands an extra blocks the save. There is no copy of the table in the app (there was until 2026-10-29); while the enums load the editor doesn't narrow and the API still decides. Also: legOfKind/isTransportKind (only a pickup, drop-off or pet taxi can be per-distance), getEnabledServiceAddons, isPerDistance, requiredAddresses(For) (by kind: a pickup needs a pickup address however it is priced), addonPriceLabel ("5 € + 2 €/km", pre-distance), addonKey, toBookingSelection (→ ids-only booking payload). Deliberately holds NO pricing math — see booking-quote.ts. Browse filter chips are kinds too: `FilterState.addOns` is a list of kinds, sent as the `additionalServiceKinds` mask (search) or `requiredAddOnKinds` (group requests).
  group-booking-requests.ts  # "Ask several providers at once" (+ "as soon as possible": `isAsap` + `activeUntil` on create/read, `startInMinutes` on accept): createGroupBookingRequest, getGroupBookingRequestsPage({ view: Mine|Inbox|Answered, isActive?, response? }), countGroupBookingRequests, getGroupBookingRequest, accept/decline/cancelGroupBookingRequest + the Audience/Status/Response/View enums. See **Group requests** below.
  addresses.ts      # createAddress → POST /api/addresses (standalone; needs non-empty `state`). Used for a group request's place (the backend records who created the row, and only the creator may use it by id). Service/user/provider addresses go inline in their own write.
  booking-quote.ts  # getBookingQuote(bookingBody) → POST /api/bookings/quote → BookingQuote. Prices a prospective booking WITHOUT creating it, through the same server code that will charge it. **The single source of every amount in the booking flow** — see Booking pricing below.
  date-only.ts      # formatDateOnly(date) → "YYYY-MM-DD" from the LOCAL calendar fields. **Every picked calendar date (birth date, certificate issue date) goes to the API through it, never `toISOString()`**: a picker returns local midnight, which is the previous day in UTC east of Greenwich — sign-up stored every Serbian birthday a day early.
  distance.ts       # haversineKm — great-circle distance, DISPLAY ONLY ("has the device moved far enough to re-route the map?"). **Not a pricing input**; the surcharge formula that used to live here is gone.
  route-path.ts     # fetchRoutePath(from,to) → { coords, km, mins } — the drawable driving POLYLINE + ETA (OSRM demo server, straight-line fallback with mins:null, never throws). Powers the LiveSession inline directions map (both platforms). Display only — never a price input.
  home.ts           # getMostPopular / getOnSale / getRecentlyBooked / getNearMe — per-row Home endpoints (/api/home/*) → ServiceDto[] in the SAME read shape as /api/services (price/rating/imageUrl/photos/currency/discounts/schedules/options/add-ons; no reviews or upcomingBookings)
  stats.ts          # Dashboard aggregates (/api/stats/*): admin overview/banner/revenue-by-service-type, provider overview/earnings/latest-reviews/recent-activity, user overview/spending/recent-activity, platform (any signed-in account) + monthOverMonthChangePct. Server-side roll-ups — use INSTEAD of fetching lists and summing in JS.
  users.ts          # UserDto, getUser(id), updateUser(user) — profile data (GET + PUT; NO PATCH — see note)
  geocoding.ts      # reverseGeocodeToAddress + forwardGeocode + getCurrentPosition + addressLabel + addressToPoint (native: expo-location, web: Nominatim/navigator.geolocation). **`addressToPoint(addr)`** is the shared "AddressDto → coordinate" resolver: stored `address.location` when present, else forward-geocodes `line1, postalCode, city, country`, null on failure. Use it instead of hand-rolling the location-else-geocode dance (stored addresses very often have `location: null`). NOTE: `getCurrentPosition()` resolves **null** on denial/timeout rather than throwing — callers must treat null as a real failure state, not "still loading", or they render an infinite spinner.
  map-tiles.ts      # THE tile source of every map, web and phone: OpenStreetMap's standard tiles (OSM_TILE_URL, OSM_MAX_ZOOM, OSM_ATTRIBUTION). Moving to another tile server is this file. See **Maps** below.
  osm-map-page.ts   # The Leaflet page behind the phone maps (components/shared/OsmMap): buildOsmMapPage, the command/event protocol, Leaflet pinned by version + SRI. See **Maps** below.
  google-maps.ts    # PARKED, imported only by the parked web-map.google.ts: the Maps JavaScript API loader (key EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY). In no bundle.
  web-map.google.ts # PARKED Google adapter for web-map's API (createGoogleWebMap). Nothing imports it.
  web-map.ts        # WEB-ONLY map adapter every .web.tsx map goes through: createWebMap(container, { center, zoom, language, isDarkMode, classicStyles? }) → one small API (addMarker with svg/element/pin visuals, addLine incl. dashed, openPopup, fitBounds, setCenter/panTo/setZoom/getCenter, onIdle, destroy). **Leaflet + OpenStreetMap tiles, always** (Google was first until 2026-12-13 and is parked; `classicStyles` is read only by the parked adapter). Callers never touch the library. Always `destroy()` in the effect cleanup (Leaflet refuses to re-initialise a container). Leaflet's `fitBounds` is **not animated**: a map destroyed mid zoom-animation throws `_leaflet_pos of undefined`. **The search/group-request map (`MapView.web`) is created once** (again only for a new theme or language; review 2026-12-16, T21): the reader's dot moves with them, and the pins are kept in step with the results by spot (a new spot gets a pin, a kept one is updated in place, a gone one removed), so a page of results paging in no longer reloads the tiles or loses the reader's pan and zoom. It fits the reader plus the pins within 25 km (else the nearest five) once, when the first pins arrive — centred on the reader at a fixed zoom, results a few km away sat just off the edge. Beside the filter rail the search map has a fixed 680px height and must not be `flex-1` (its 0 flex-basis beats the height in a content-sized column, which pinned it to its 400px minimum). Leaflet specifics handled inside: the container gets `isolation: isolate` (Leaflet's z-index 400–1000 panes otherwise paint over the screen's own overlays — the picker's centre pin, the live map's chip) and a non-scrolling focus (Leaflet focuses on mousedown, which scrolled a half-visible map and swallowed the first click on a pin). OSM labels are local-script (Cyrillic in Belgrade), and dark mode dims the tiles.

context/
  AuthContext.tsx   # isLoggedIn, isAdmin, isPartner, currentUser, auth actions
  EnumsContext.tsx  # Fetch-once enum cache, cleared on logout
  ThemeContext.tsx  # isDarkMode, toggleDarkMode

components/shared/  # Reusable UI — ALWAYS check here first before creating a new component
components/layout/  # The web design's chrome: AppShell (wraps the navigator), SideNav, TopBar, AuthLayout (the signed-out shell)
components/         # One-off or screen-specific components (e.g. FilterModal)

screens/<name>-screen/
  containers/   # Smart component: data fetching, state, navigation logic
  components/   # Dumb/presentational sub-components for that screen

hooks/          # Custom hooks
  useResponsive.ts    # Which of the two designs to render, by WINDOW WIDTH (see Responsive layout)
  useFormChain.ts     # Enter advances a form's fields and submits from the last (see Forms below)
  useEscapeToClose.ts # Esc closes a dialog on web — <Modal onRequestClose> never fires for a key press
  useLocation.ts      # Geolocation + reverse geocode
  useThemeColors.ts   # Single source of truth for the dark/light palette (see Styling System)
  useSafeAreaSpacing.ts # Status bar / navigation bar insets as layout numbers (see Safe areas)
  usePageGutter.ts    # THE page gutter (edge-to-content space): 16 on the phone, 32 on the web design (= ContentContainer's, so a body lines up under its page title). Pad every screen body, header row, sheet and edge-to-edge scroller with `gutter.value` / `gutter.px` / `gutter.mx` / `gutter.negMx` — never a literal `px-6` or `paddingHorizontal: 24`. Card interiors keep their own padding. `__tests__/responsive/pageGutter.test.ts` fails on a scroll container that hard-codes its sides again
  useAppNavigation.ts # Back-vs-Up navigation helpers: resetToTab/resetToScreen/resetToAuth/goUp/leaveTo (see Navigation)
  useDebouncedValue.ts # A value that settles N ms after the last change — for filters that drive a request (a price slider emits a value per frame of the drag)
  useNearBottomLoader.ts # Loads the next page as the reader nears the bottom. **Native is a no-op** (the ScrollView's own onScroll covers it); the `.web.ts` variant listens to whichever ancestor actually scrolls, because `ScreenLayout` owns a single page-level scroll pane on web and flattens each screen's ScrollView into it — so the list's own `onScroll` never fires and the "infinite" scroll used to stop dead at page one. Verified by `visual/infinite-scroll.spec.ts` in a real browser; Jest cannot see it (no scrolling in a virtual tree)
  useReviewModal.ts   # "Leave a review" modal lifecycle: { target, submitting, open, close, submit } + createReview POST (pairs with components/shared/ReviewModal)
  useCurrency.ts      # Resolves which currency to render an amount in + the helpers to render it: { code, money, perUnit, wrap, prefix, suffix } (see Money & Currency)
navigation/
  navItems.ts         # THE list of navigation destinations — read by both TabBar and SideNav
  navigateToNavItem.ts# Navigating + reading the active route from OUTSIDE the navigator (the shell). `navItemHref`/`pressNavItem` make every sidebar entry a real `<a href>`: a plain click stays in the app, Ctrl/Cmd/Shift and middle click open a new tab
  links.ts          # The same for cards inside screens: `linkTo(navigation, route, params)` returns `{ href, onPress }` to spread on a service card, provider link, booking row or the shared `Button` (which takes `href`). Used by the Home rails, Search results, a provider's services, a service's provider, My Bookings' "View details", Partner Hub activity, an admin's partner bookings and group requests' "View booking"; the web map's pin cards build `<a>` from `screenHref` + `followLink`. A card made a link must hold no button of its own — a click on it would follow the link too (so a booking card links only its "View details")
  linking.ts          # URL <-> screen map (web addresses, petbooker:// deep links). Open a service with `navigate('ServiceDetail', serviceDetailParams(dto))` — the id makes the URL `/services/{id}`; the DTO is a render head start kept out of the query string. Passing only `{ service }` produced `/services/undefined?service=[object Object]`, which broke on reload.
  navigationRef.ts    # Container ref for navigating without a screen
  tabTransition.ts    # useTabSlideOptions() — the horizontal tab slide (see Navigation)
assets/         # Images, fonts
CLAUDE.md       # This file — primary AI context. (.github/copilot-instructions.md is a legacy copy for GitHub Copilot)
WEB_LAYOUT.md   # The two designs (mobile / web), what switches between them, and the rules
WEB_LAYOUT_TESTING.md # How both designs are tested + the behaviour-difference register (B1–B15)
```
