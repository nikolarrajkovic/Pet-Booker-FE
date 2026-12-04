# PetBooker FE — Claude Instructions

> **App review 2026-10-15** (both repos, branches `claude/review-2026-10-15`): [`PetBookerBackend/docs/app-review-2026-10-15.md`](../PetBookerBackend/docs/app-review-2026-10-15.md) — what was fixed, and the logic gaps left for a joint decision.
>
> **Review 2026-10-14:** [`docs/code-review-2026-10-14.md`](docs/code-review-2026-10-14.md). Its findings were fixed the same day (status table at the end); still open: resizing photos on the device before upload (needs a native module), and dev-only deprecation warnings. Read **Sessions** under Key Conventions before touching auth, `services/http.ts`, `hub-connection.ts` or token storage.

## Stack
- React Native + Expo SDK 54 (Android, iOS, Web)
- TypeScript, NativeWind (Tailwind CSS for RN), React Navigation v7
- No third-party server-state library (no React Query / SWR) — a small in-house one instead: `services/cache.ts` + `hooks/useResource.ts` (see **Server state** below)
- API base URL (dev): `http://localhost:5161` — read from `process.env.EXPO_PUBLIC_API_BASE_URL`

---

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
  google-maps.ts    # WEB-ONLY Maps JavaScript API loader: loadGoogleMaps(language?) (idempotent script inject; key from EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY, sr → sr-Latn labels) + DEV_MAP_ID. Key is referrer-restricted (localhost:8081) + API-restricted; billing-less key = "For development purposes only" watermark, which is expected in dev. Only import from .web.tsx files.
  web-map.ts        # WEB-ONLY map adapter every .web.tsx map goes through: createWebMap(container, { center, zoom, language, isDarkMode, classicStyles? }) → one small API (addMarker with svg/element/pin visuals, addLine incl. dashed, openPopup, fitBounds, setCenter/panTo/setZoom/getCenter, onIdle, destroy). Google when the Maps API loads; **Leaflet + OpenStreetMap tiles when it doesn't** (missing/placeholder key, wrong origin, blocked script) — so no web map is ever blank. Callers never touch either library. Always `destroy()` in the effect cleanup (Leaflet refuses to re-initialise a container). Leaflet's `fitBounds` is **not animated**: the search map is rebuilt as results page in, and a map destroyed mid zoom-animation throws `_leaflet_pos of undefined`. The search/group-request map (`MapView.web`) fits the reader plus the pins within 25 km (else the nearest five) on open — centred on the reader at a fixed zoom, results a few km away sat just off the edge. Beside the filter rail the search map has a fixed 680px height and must not be `flex-1` (its 0 flex-basis beats the height in a content-sized column, which pinned it to its 400px minimum). Leaflet specifics handled inside: the container gets `isolation: isolate` (Leaflet's z-index 400–1000 panes otherwise paint over the screen's own overlays — the picker's centre pin, the live map's chip) and a non-scrolling focus (Leaflet focuses on mousedown, which scrolled a half-visible map and swallowed the first click on a pin). OSM labels are local-script (Cyrillic in Belgrade) and dark mode dims the tiles — acceptable for a fallback; the real key restores Google.

context/
  AuthContext.tsx   # isLoggedIn, isAdmin, isPartner, currentUser, auth actions
  EnumsContext.tsx  # Fetch-once enum cache, cleared on logout
  ThemeContext.tsx  # isDarkMode, toggleDarkMode

## Server state — read through the cache, never a bare `useEffect`

**Fetch with `useResource` (single row/list) or `usePagedList` (paged list). Do not hand-roll
`useState` + `useEffect(load, [])` — that is the bug this replaced.**

React Navigation keeps a screen you navigate away from MOUNTED (`App.tsx` sets no `unmountOnBlur`
/ `freezeOnBlur`), so a mount-only fetch renders the data it got the first time the screen opened
and never asks again — on a TAB, for the rest of the session. Verified live: renaming a service in
the database, then returning to the Search tab, issued **no request at all** and kept the old name.

- `services/cache.ts` — one shared entry per `[resource, ...params]` key, in-flight dedupe,
  resource-level `invalidate()`, cleared on sign-out. No React in it.
- `hooks/useResource.ts` — cache-backed read. `isLoading` means "nothing to show"; a refresh over
  existing data reports via `isRefreshing`, so revalidating never blinks the screen back to a
  spinner. Refreshes on focus, on app foreground, and on invalidation.
- `hooks/usePagedList.ts` — same lifecycle for paged lists; pass `resource` to opt in. It refreshes
  the pages already loaded (not just page 1, which would truncate a scrolled list), up to
  `MAX_QUIET_REFRESH_PAGES`; deeper lists set `isStale` instead. **`isLoading` is true from the
  render that changes the query** (`fetchPage`'s identity), not only once the new request starts:
  rows held until then answer the previous query. Search (a tab that stays mounted) showed the last
  search's results after a type was picked on Home; it also applies a navigated type at once
  instead of through the price slider's debounce.
- **Invalidation is automatic.** `apiRequest` derives the resource from the path and invalidates it
  after any successful non-GET, so `services/*.ts` writers need no invalidation code. Cross-resource
  effects are declared once in `RESOURCE_FANOUT` (a booking write also refreshes stats/home/services).
- **Live updates** come from the existing SignalR notification push:
  `services/notification-invalidation.ts` maps a notification to the resources it changed, which is
  the only thing that can refresh a screen the user is SITTING ON while the other side acts.
  Note `type` arrives as a NUMBER over SignalR and as a member NAME in a device-push data bag.
- **Form screens opt out** with `revalidate: false` — a background refresh under a half-filled
  form would overwrite what the user is typing.

---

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

---

## HTTP Layer — `services/http.ts`

### Request helpers — write every new service call with these
`apiJson` / `apiList` / `apiPage` / `apiVoid` take a **path** (not a URL) plus one options object, and fold the whole request dance — base URL, query string, `apiAuthFetch`, `response.ok`, `parseApiError`, pagination unwrap — into one call. The primitives below still exist and are what these are built from, but a service function should not be assembling them by hand.

- **`apiJson<T>(path, opts)`** — request returning a JSON object.
- **`apiList<T>(path, opts)`** — list endpoint → `T[]` (unwraps the pagination envelope).
- **`apiPage<T>(path, opts)`** — list endpoint → `PagedResult<T>` (for `usePagedList`).
- **`apiVoid(path, opts)`** — response body ignored (`DELETE`, `/admin/*` approve+decline, booking lifecycle POSTs). Never reads the body, so it is safe against `204 No Content`.
- **`apiRequest(path, opts)`** — the raw `Response`, for the rare case needing headers or a custom parse.
- Options: `{ method?, query?, body?, fallback, context, isPublic? }`. `fallback` + `context` are required — they are the message shown when the API says nothing useful, and the dev-console tag. `body` is JSON-stringified unless it is `FormData`. `isPublic: true` uses the unauthenticated `apiFetch` **and** sets the JSON headers itself (`apiFetch`, unlike `apiAuthFetch`, does not — a public POST without them 415s).
- **`buildQuery(params)`** — object → query string. Drops `undefined`/`null`/`''`; **keeps `false` and `0`**, which are real filter values here (`ApprovalStatus=0` is Pending, `IsRead=false` drives the unread badge). Keys are sent verbatim, and an unknown query param binds to nothing rather than erroring — check names against swagger.

```ts
export function getReviews(params?: GetReviewsParams): Promise<ReviewDto[]> {
  return apiList<ReviewDto>('/api/reviews', {
    query: { ServiceProviderId: params?.serviceProviderId, Page: params?.page ?? 1 },
    fallback: 'Failed to load reviews.',
    context: 'getReviews',
  });
}
```

### Primitives (what the helpers are built from)
- **`apiFetch(url, init?)`** — Unauthenticated. Use for public endpoints.
- **`apiAuthFetch(url, init?)`** — Automatically attaches `Authorization: Bearer <token>`. Use for all authenticated endpoints. Gets its token from `services/session.ts` (renewed when expired, one refresh shared by every caller), and a **401 on a token older than a minute renews once and retries** — the token's permissions can be behind the server's (an approval, a newly granted command). See **Sessions** under Key Conventions.
- **`getApiBaseUrl()`** — Returns `EXPO_PUBLIC_API_BASE_URL` with any trailing slash stripped (throws if unset). **Single source of truth** — every service builds URLs from this. Never re-implement it locally.
- **`parseApiError(response, fallback, context?)`** — Extracts a human-readable message from a failed `Response`. Resolution order: the API's validation envelope (`{ error, details: [{ propertyName, errorMessage, errorCode }] }`) → ASP.NET ModelState (`{ errors: { Field: ["msg"] } }`) → `{ message }` → `{ detail }` → `{ title }` → `{ error }` → raw text → `fallback`. Pass a `context` tag (e.g. `'createPet'`) for the dev console log. **Use this in every `if (!response.ok)` block** instead of re-writing the parse logic.
  - Both validation shapes render **one rule per line**, with the field label (`Request.Phone` → "Phone", via the exported `humanizeFieldName`) prepended **only when the message doesn't already name the field** — the backend writes most rules in prose ("Phone must start with +381…"), so an unconditional prefix read "Phone: Phone must start with…", while terse FluentValidation messages ("must not be empty.") are meaningless without it.
  - **A JSON body it can't read never reaches the user** — the caller's `fallback` does. The old version returned the raw response text whenever no known key matched, so a 422 surfaced on screen as the literal `{"error":"Validation failed.","details":[…]}` blob. That is also why the `fallback` you pass should name the action ("Couldn't save your profile."), not repeat "Something went wrong".
- **`extractPageItems<T>(raw)`** — Extracts the items array from any paginated or plain list response. Handles plain array, `{ items }`, `{ data }`, `{ results }`, `{ value }`. **Always use this** instead of inline `Array.isArray` branching in service list functions.
- **`getErrorMessage(error, fallback?)`** — Normalizes an unknown thrown value (from a `catch`) into a display string. Services throw `Error` (via `parseApiError`), so this is `error.message` in the common path, with a generic fallback otherwise. **Use this to feed any user-facing error display** (toast / inline) — `catch (e) { showError(getErrorMessage(e, 'Could not …')); }`.
- **`ApiError`** (what `apiRequest` throws) carries `status`, the error's `code`, every rule's `codes` (`hasCode(code)` checks both), and `details`: each failed rule of a 422 as `{ field, code, message }` (`field` is the API's `propertyName`, e.g. `Request.Description`). `ApiError.fieldOf(detail)` gives the form field (`description`), so a form can put the server's message under the field it names (adoption maps `Community_ObjectionableContent`, `Adoption_ContactInMessage` and `Adoption_MoneyInReply` this way).
- **`registerSessionExpiredHandler(handler)`** — Registers a callback invoked when a token refresh fails. Called by AuthContext on mount. Do not call this elsewhere.
- **`registerApiLanguage(lang)`** — Registers the active UI language; every `apiFetch`/`apiAuthFetch` request then carries an **`Accept-Language`** header (`sr,en;q=0.8` style) so the backend returns localized validation messages / notifications / emails. Called by LocaleContext on restore + language change. Do not call this elsewhere.
- **Rule**: Never call `fetch()` directly. Prefer the request helpers above; drop to `apiFetch`/`apiAuthFetch` only where a call genuinely does not fit them (the token-extracting `/auth/login` + `/auth/refresh`, and the multipart uploads in `files.ts`).
- FormData bodies: do NOT set `Content-Type` — the runtime must set it with the multipart boundary.
- In dev mode, all requests/responses are logged to console.

If you are writing the pattern below by hand in a service, use `apiJson`/`apiList`/`apiPage`/`apiVoid` instead — it is what they do:
```ts
if (!response.ok) {
  throw new Error(await parseApiError(response, 'Failed to …', 'fnName'));
}
```

---

## Services

### `services/auth.ts`
- `loginWithEmailPassword(payload)` → POST `/auth/login` → `{ accessToken, refreshToken }`
- `refreshAccessToken(refreshToken)` → POST `/auth/refresh` → `{ accessToken, refreshToken? }`
- `registerUser(payload)` → POST `/auth/register`. Carries `acceptedTermsVersion` (`LEGAL_VERSION`); Register requires the terms checkbox first. `dateOfBirth` goes as a plain `YYYY-MM-DD` (`formatDateOnly`), not an instant.
- `getMe()` → GET `/auth/me` (auth) → `CurrentUser`
- `confirmEmail(email, code, password)` → POST `/auth/confirm-email`. **The sign-up's password goes with the code** (review 2026-11-02): the code proves the inbox, the password proves the sign-up, since anyone can start a sign-up for any address and a later sign-up replaces an unconfirmed one. Register and Login (on `Auth_EmailNotConfirmed`) hold the just-typed password in memory only (`holdSignUpPassword`, never stored or put in a URL); Verify Email uses it, and asks for it after a reload or when the server answers `Auth_SignUpPasswordMismatch` (offering Sign up again). `Auth_EmailInUse` now means a **confirmed** account, so Register offers Sign in / Forgot password, not "Verify instead".
- `resendConfirmation(email)` → POST `/auth/resend-confirmation`
- There is **no** `PUT /auth/profile` (removed 2026-11-03): it edited only the sign-in copy of the name and username. Profile edits go through `updateUser` → `PUT /api/users/{id}`, which keeps AuthApi's copy in step. **Email is read-only server-side**; AccountScreen keeps the email field read-only.
- `changePassword({ currentPassword, newPassword, confirmPassword })` → POST `/auth/change-password` (auth)
- `forgotPassword(email)` → POST `/auth/forgot-password` (public). The email (in the account's language) links to `/forgot-password?token=…`: `ForgotPasswordScreen` reads `route.params.token` and opens straight on the new-password step with the token hidden; the code in the email still works pasted into step 2.
- `resetPassword({ resetToken, newPassword, confirmPassword })` → POST `/auth/reset-password` (public)
- `logout(refreshToken?, allDevices?)` → POST `/auth/logout` (auth). Called best-effort by `signOut()` before clearing tokens, **naming this device's refresh token so only this session ends** (each sign-in is its own session; a body-less logout ends them all). `allDevices: true` is "sign out everywhere".
- Type `CurrentUser`: `{ id, email, emailConfirmed, roles[], groups[], userName, firstName, lastName, serviceProviderId?, providerProfileId?, preferredLanguage?, preferredCurrency? }`. `serviceProviderId` (0 = none) is the partner's own provider — partner screens read it directly instead of fetching the provider list (P1). `preferredLanguage`/`preferredCurrency` are display preferences the gateway resolves from UserNotificationSettings (2026-07); currency is display-only — payments are always in RSD for now.

### `services/token-storage.ts`
- `saveTokens(accessToken, refreshToken?)` — stores each token with its expiry read from the JWT's `exp` (30 s early); 30 min / 7 days only when a token can't be read
- `getAccessToken()` — returns null if expired
- `getRefreshToken()` — returns null if expired
- `clearTokens()` — wipes all stored tokens
- Native: `expo-secure-store` | Web: `localStorage`

### `services/enums.ts`
- `fetchEnums()` → GET `/enums` (auth) → `EnumsData`
- **Never call directly from screens** — always use `useEnums()` from EnumsContext.
- `EnumsData` keys: `paymentType`, `serviceProviderType`, `discountType`, `bookingStatusType`, `paymentStatus`, `sex`, `paymentMethodStatus`, `bookingState`, `providerProfileStatus`, `pushPlatform`, `emailTemplateType`, `petSpeciesType`
- Each key is `EnumEntry[] = { value: number, name: string }[]`
- **`petSpeciesType` is a FLAGS enum**: 0=None, 1=Dog, 2=Cat, 4=Parrot, 8=Turtle, 16=Fish, 32=Snake, 64=Other, 127=All (All was 63 until Other existed; a stored 63 now means "the six named ones, not Other"). Other new enums (`ApprovalStatus`, `NotificationType`, `PricingUnit`, `PetWeightBracket`, `DayOfWeek`) exist in swagger but are NOT exposed via `/enums`.

### `services/pets.ts`
- `getPets(ownerUserId)` → GET `/api/pets?OwnerUserId={id}` (auth) → `PetResponse[]`. **The filter is force-scoped server-side** (2026-08-06): a non-admin's `OwnerUserId` is replaced with their own id, so this always returns the caller's own pets. A provider reads a *booked* pet by id (allowed for the owner, an admin, or a provider with a booking for that pet — 404 otherwise), never by listing.
  - Handles paginated wrappers: plain array, `{ items }`, `{ data }`, `{ results }`
- `createPet(input)` → auto-uploads photos via `uploadFilesBulk()` first, then POST `/api/pets`
  - Sex mapping: "male" → 1, "female" → 2 (else 0). **Pet type is the `petSpeciesType` FLAGS enum**: Dog=1, Cat=2, Parrot=4, Turtle=8, Fish=16, Snake=32, Other=64 — use the exported `PetSpecies` const, never sequential 1–6 (the old 1–6 mapping is wrong for everything past Cat). A pet is exactly one kind: the API refuses None, All and combinations.
  - **Other needs `speciesDetail`** (what the animal is, ≤ `SPECIES_DETAIL_MAX_LENGTH` = 100; the Community plan, backend `docs/community/foundations.md` §2). Create and update send it only for Other (`speciesDetailForWrite`); the form asks for it in `components/shared/SpeciesPicker` (Add/Edit Pet, and later the adoption listing form, which passes its `notice`).
  - Weight/height unit conversion (kg↔lbs, cm↔in) via geolocation
- `updatePet(input)` → PUT `/api/pets/{petId}`. Takes `UpdatePetInput` (= `CreatePetInput` + `petId` + optional `originalPhotos`). Separates already-uploaded photos (http/https URIs) from new local photos, uploads only the new ones, and preserves existing photo metadata.
- `deletePet(petId)` → DELETE `/api/pets/{petId}`
- **`speciesLabel(tEnum, type, speciesDetail)`** → what kind of animal a pet is, for display: the owner's words for an Other pet, the translated species otherwise. Every pet label goes through it (My Pets, booking pet pickers, live session, group requests, `petFacts`), so an Other pet never shows as just "Other".
- Type `PetResponse`: `{ id, ownerUserId, name, type, speciesDetail?, breed, sex, dateOfBirth, ageYears, weightKg, heightCm, dietaryNotes, favoriteFood, additionalNotes, photoUrl, isActive, createdAt?, updatedAt?, ownerUser?, photos[] }`. GET also populates the read-only `ownerUser` include (`{ id, userName, email }`). Photo entries have no `contentType` (removed from the API's `PhotoDto`).

### `services/files.ts`
- `uploadFile(uri, fileName?, mimeType?)` → POST `/files/upload` (auth, multipart) → `UploadedFile`
- `uploadFilesBulk(files[])` → POST `/files/upload/bulk` (auth) → `UploadedFile[]`; a refusal throws `ApiError` with its status, so the edge's 413 (an HTML body) can be told apart
- `uploadFilesInBatches(files[], maxBytes = 10 MB)` → the same, in batches whose summed size stays under `maxBytes`, one after another, results in input order (`uploadBatches` plans them: a file of unknown size or over the limit goes alone; a web data URI's size is decoded from it). The API edge refuses requests over 12 MB, which ten phone photos together easily are. Adoption listings use it.
- Type `UploadedFile`: `{ id, src, originalName, contentType, sizeBytes }`
- Web: handles base64 data URIs. Native: handles file system URIs.
- Prefer bulk upload over individual uploads.
- **`GET /files/{storedName}` is anonymous (verified live 2026-06-20)** — returns 200 without a Bearer token, so plain `<Image>`/`<img>` tags load relative `/files/...` photos fine. (The 2026-06 API update had briefly required auth on file GET, breaking every image; that's been reverted — old BACKEND_GAPS F1, now resolved.)

### `services/open-document.ts`
- `openDocument(url, t)` opens a document (PDF, DOCX) through `Linking`; a failure shows `common.fileOpenErrorTitle/Msg` and resolves false. `formatFileSize(bytes, t)` reads "180 KB" / "1.2 MB" in the reader's number format. **The one opener and size formatter**: the admin application and partner screens use them (their local `openDownload`/`formatBytes` copies are gone), the adoption agreement does, and health record attachments (FE-H3) will.

### `services/service-providers.ts`
- **Types**: `ServiceProviderDto`, `AddressDto`, `PhotoDto`, `CertificateDto`, `ProviderViewModel`. Exported const `ApprovalStatus` = { Pending: 0, Approved: 1, Declined: 2 } (shared by providers, certificates, and reviews).
- **`ProviderViewModel`** / **`providerToViewModel(dto)`** — provider display shape + mapper, used by **ProviderDetail** (the provider page). The rest of the app is service-centric (Home, Search → ServiceDetail → BookService → ReviewBooking all pass the `ServiceDto`). ProviderDetail is opened from the provider card on ServiceDetail and by URL (`/providers/:providerId`): it takes `{ providerId, provider? }` — the id is enough (it fetches the record), the view model is only a head start from a list and stays out of the URL. It lists the provider's **active** services, marking those with `isBookable === false` as Unavailable (they open ServiceDetail, not the booking form). (Admin screens use `ServiceProviderDto` directly.)
- **`resolveImageUrl(src)`** — prepends `getApiBaseUrl()` to relative `/files/...` paths; returns absolute URLs as-is.
- `getServiceProviders(params?)` → GET `/api/service-providers` (auth) → `ServiceProviderDto[]`. Params: `name`, `city`, `type`, `isApproved`, `approvalStatus`, `page`, `perPage`. The **`IsApproved`/`ApprovalStatus` server filters exist (verified live)** — use them instead of fetching all and filtering. There is still no `UserId` filter, but a partner's own provider id is now on `/auth/me` as `currentUser.serviceProviderId` (P1 resolved) — read it directly; don't fetch the list to find your own provider.
- `getServiceProvider(id)` → GET `/api/service-providers/{id}` (auth) → `ServiceProviderDto`
- `deleteServiceProvider(id)` → DELETE `/api/service-providers/{id}` (auth). No longer used for rejection — admin reject now uses `declineServiceProvider()` (see `services/admin.ts`).
- `providerTypeLabel(type)` → friendly label for a `ServiceProviderType` enum value.
- Provider GET carries read-only `approvalStatus` (ApprovalStatus), `declineReason`, `isApproved` (legacy mirror), and writable `contactEmail` (the applicant's email). **`contactEmail` and `declineReason` come back `null` for anyone but an admin or the provider's owner** (2026-08-06, list and find-by-id alike) — the admin review screens are unaffected; don't build a user-facing feature on either.
- `createServiceProvider(payload)` → POST `/api/service-providers` (auth)
  - Payload (`CreateServiceProviderPayload`): `{ fullName, email, phone, streetAddress, city, state, zipCode, selectedServices[], yearsOfExperience, aboutYou, motivation, profilePhoto, petPhotoFiles[], governmentIdFiles[], certificateFiles[], userId }`
  - Uploads all files (profile photo + pet photos + government IDs + certificates) in **one** `uploadFilesBulk()` call, then routes them into the DTO: profile + pet photos → `photos[]` (`isSelected`); government IDs → `governmentIdPhotos[]` (`isFront`); certificates → `certificates[]`, each referencing its upload via `fileIds: number[]`.
  - The applicant's email is sent as `contactEmail`. Approval is server-controlled: new applications start Pending (`approvalStatus = 0`); an admin approves/declines later. Certificate `isApproved` is read-only too. The DTO has no top-level `city`/`photoUrl`; city lives in `address`.

### `services/services.ts`
- **Types**: `ServiceDto`, `ServiceScheduleDto`, `ServiceFoodPricingDto`, `ServicePricingOptionDto`
- **`ServiceDto`** — `{ id?, serviceProviderId, name?, description?, type?, isActive?, pricing?, details?, schedules?, photos? }`. There are **no top-level `notes`/`basePrice`/escrow fields** (removed from the API) — the description is `description` and all money fields live under `pricing`.
- `pricing` contains: `{ basePrice, unit? (PricingUnit 0–3), isEscrowPercentEnabled, escrowPercent?, escrowAmount }`. **Add-on money is NOT here any more** — the old `pickupPrice`/`petReturnPrice`/`specialNeedsPrice` fields are gone; each optional extra is its own `additionalServices` entry (below).
- **`additionalServices`** — the service's **open-ended catalog of optional extras**, which replaced the three fixed add-ons (`details.is*Provided` flags + the `pricing.*Price` money). Each `AdditionalServiceDto` is `{ id?, serviceId?, name, description?, chargeType, price?, distancePrice?, distanceLeg?, isActive?, currency? }`. **`chargeType` decides which price field applies and the two must agree** (the API 422s a mismatch): `0 = Flat` uses `price`; `1 = PerDistance` needs a `distancePrice` (`LocationBasedPriceDto` — `{ baseFee, perKmFee, freeDistanceKm?, maxDistanceKm? }`) **and** a `distanceLeg` (`0 = Pickup`, `1 = DropOff`, `2 = RoundTrip`) naming which measured leg it bills. Writable **nested** on the service POST/PUT (upsert by id: known ids update in place, id-less rows are created, omitted rows are **removed**; omit the whole field to leave the catalog untouched) or standalone via `/api/service-additional-services` (not wired). Nested entries must NOT declare their own `currency` — the root's governs the aggregate. Read helpers live in `services/service-addons.ts`; the AddEditService editor maps onto it via `AdditionalServiceEntry` / `entryToAdditionalServices` (`my-services-screen/serviceModel.ts`). **Never reimplement the per-km formula from `distancePrice`** — ask the quote endpoint (see Booking pricing).
- `details` contains: `{ supportsLiveTracking, acceptedSpecies? (PetSpeciesType FLAGS, 63=All), minWeightKg?, maxWeightKg?, minDurationMinutes?, maxDurationMinutes?, leadTimeHours?, maxConcurrentBookings?, foodPricings? }`. **`supportsLiveTracking` is only legal on a Walker (1) or Transporter (5) service** — any other `type` 422s. The form has no toggle for it, so `uiToServiceDto` derives it from the type rather than round-tripping the stored value: otherwise re-typing a tracked Walker to Groomer failed on a setting the provider can't see. The add-on booleans that used to live here are gone with the fixed catalog. `acceptedSpecies`/`maxConcurrentBookings` are **non-nullable server-side** — omitting either on a PUT resets it to 0/None, so `uiToServiceDto(form, original)` round-trips them from the original DTO (defaults: 63 / 1 on create).
- `schedules` — per-day working-hours windows (`{ serviceId, day (0=Sun…6=Sat), from, to }` with `from`/`to` as `"HH:mm:ss"`), embedded on GET and **written nested on the service POST/PUT**: a non-empty array replaces the stored windows wholesale, an empty one leaves them untouched (the Photos convention). So the only case needing `/api/service-schedules` is clearing them all — `clearServiceSchedules` in `services/service-schedules.ts`. UI↔DTO translation is `serviceModel.ts` (`schedulesToWorkingHours`/`workingHoursToSchedules`).
- `pricingOptions` — duration/price variants (`ServicePricingOptionDto`: `{ id?, serviceId, name, description?, durationMinutes, price }`), embedded read-only on GET and **written nested on the service POST/PUT** (nullable array; a provided one is the desired full set upserted by id, `[]` clears every tier). The standalone `/api/service-pricing-options` CRUD (see `services/service-pricing-options.ts`) stays for editing one tier on its own. **Coexist rule (server-enforced): a service with ≥1 option requires every booking to send a `pricingOptionId`; an option-less service keeps classic free-range from/to booking.** `uiToServiceDto` writes `pricing.basePrice` = the cheapest tier so a card's "from" price is right even where only `price` is read. `effectiveOptionPrice(svc, option)` mirrors the server's discount math for display (percent → `price * (1 - amt/100)`, fixed → `max(0, price - amt)`, from `appliedDiscountType`/`appliedDiscountAmount`).
- `type` is **writable** (ServiceProviderType) — the Service Type picker persists now (old gap S4 is closed).
- `address` is **writable inline** on POST and PUT: a newly picked address goes as `id: 0` and the server updates the service's own row in place (or creates one), never linking an existing row by id; `null` removes the override so the service falls back to its provider's address. (The PUT used to 500 on a new inline address — BACKEND_GAPS S7 — fixed server-side 2026-09.) Handled by `resolveServiceAddressForSave()` in `my-services-screen/serviceModel.ts`.
- `getServices(params?)` → GET `/api/services` (auth) → `ServiceDto[]`. Params: `serviceProviderId`, `name`, `type` (the service's own type), `providerType` (the OWNING PROVIDER's type — a different filter), `isActive`, `hasAdditionalServices`, `additionalServiceName`, `page`, `perPage`, plus the **browse filters** below. The fixed-add-on filters (`IsProvidingPickup`/`IsProvidingReturn`/`IsProvidingSpecialNeeds`) died with the fixed add-ons; the FE kept sending them until 2026-08-10, and since an unknown query param binds to nothing, a "filtered" search silently returned everything. **When adding a list filter, check it against `/swagger/v1/swagger.json` — a wrong name fails silently, it does not 400.**
- **Browse filters — applied by the SERVER, over the whole catalogue** (added 2026-09-15 with the one-per-line results list): `types[]` (multi-select counterpart of `type`), `minPrice`/`maxPrice` **+ `priceCurrency`**, `minRating`, `acceptedSpecies` (PetSpeciesType FLAGS OR-ed — matches a service accepting ANY of them), `additionalServiceKinds` (`AdditionalServiceKind` FLAGS OR-ed — the service must offer **all** of them), `onSaleOnly`, `availableOn` ("YYYY-MM-DD": working that weekday) + `timesOfDay` (`DayPeriod` flags 1/2/4/8: morning/afternoon/evening/night — a works-then match, not free capacity), and `sortBy` (`ServiceSortBy`: Default/PriceAsc/PriceDesc/RatingDesc/MostReviewed/Newest/Popularity). **These exist because the results list pages itself as you scroll** — a `.filter()` over the loaded rows can only narrow the page that happened to arrive, so a narrow filter showed a handful of matches and the result count described that subset rather than the search. **Never filter a paged list in the client**; add the parameter to `ServiceSearch` on the backend instead.
  - `minPrice`/`maxPrice` bound the price the user is **shown** (base price after any live promotion), and **`priceCurrency` is not optional in practice**: reads are converted to the viewer's currency at the API edge, so a bound typed against those numbers is in that currency, and without the declaration the server compares it against stored RSD and matches almost nothing. `SearchScreen` sends `useCurrency().code`.
  - `minRating` excludes unrated services rather than treating them as 0 — "4 stars and up" is a claim about reviews.
  - Array params go out as **one repeated key each** (`Types=1&Types=2`), which `buildQuery` now does for any array value. Joining them (`Types=1,2`) binds to nothing and — since an unknown-shaped query param is ignored, not rejected — silently returns unfiltered results.
- `getService(id)` → GET `/api/services/{id}` (auth) → `ServiceDto`
- `createService(service)` → POST `/api/services` (auth) → `ServiceDto`
- `updateService(id, service)` → PUT `/api/services/{id}` (auth) → `ServiceDto`
- `deleteService(id)` → DELETE `/api/services/{id}` (auth)
- `GET /api/services/{id}/availability?from=&to=` → `{ serviceId, days: [{ date, windows[] }] }` (wired — BookServiceScreen). `from`/`to` must be **date-only** strings (`2026-06-12`) — full ISO datetimes 400 — and the range is capped at **31 days** (422 naming `To`, as is `to < from`). An **unknown service id 404s** (it was a 422 until 2026-08-07). Readable by the **ServiceProvider group too**, so a partner screen can show its own free/busy. `windows` derives from the service's schedules, minus the provider's real bookings (`remainingCapacity`).

### `services/service-schedules.ts`
- **Type**: `ServiceScheduleDto` (re-exported from `services.ts`) — `{ id?, serviceId, day (0=Sun…6=Sat, .NET DayOfWeek), from, to }`; `from`/`to` are `"HH:mm:ss"`.
- `getServiceSchedules(serviceId)` → GET `/api/service-schedules?ServiceId=` (auth, unwrapped) → `ServiceScheduleDto[]`. (Reads usually come from the embedded `service.schedules[]` instead.)
- `createServiceSchedule(s)` → POST, `updateServiceSchedule(id, s)` → PUT, `deleteServiceSchedule(id)` → DELETE.
- **`clearServiceSchedules(existing)`** — deletes every one of a service's windows. The *only* schedule write not carried by the service POST/PUT: a non-empty nested `schedules` array replaces the stored windows wholesale, but an empty one means "leave untouched", so a provider switching every day off needs this. Do not reintroduce a per-day reconciler — it cost up to seven requests per save, each able to fail on its own.
- UI↔DTO translation lives in `screens/my-services-screen/serviceModel.ts`: `schedulesToWorkingHours(schedules)` (prefill, disabled-by-default Mon→Sun) and `workingHoursToSchedules(workingHours, serviceId)` (enabled days only, called by `uiToServiceDto`).

### `services/service-pricing-options.ts`
- **Type**: `ServicePricingOptionDto` (re-exported from `services.ts`).
- `getServicePricingOptions(serviceId)` → GET `/api/service-pricing-options?ServiceId=` (auth, unwrapped). (Reads usually come from the embedded `service.pricingOptions[]` instead.)
- `createServicePricingOption(o)` → POST, `updateServicePricingOption(id, o)` → PUT, `deleteServicePricingOption(id)` → DELETE. Write ownership is server-enforced (a provider can only manage options on their own services).
- **There is deliberately no bulk reconciler here.** Tiers are written nested on the service (`ServiceDto.pricingOptions` — the desired full set, upserted by id in the same request; `[]` reverts the service to classic free-range booking). Client-side diffing cost one request per changed tier and, because an option write declares no `currency` of its own, stored a provider's EUR prices as RSD; the nested write converts them with the aggregate's declared currency.
- UI↔DTO translation lives in `screens/my-services-screen/serviceModel.ts`: `pricingTiersToOptions(tiers, serviceId)` (only tiers with a resolvable duration + parseable price become options; the duration label is the option `name`, called by `uiToServiceDto`) and the shared duration label↔minutes map (`DURATION_OPTION_LABELS`, `minutesToDurationLabel`, `durationLabelToMinutes` — unmapped minutes decode as `"{n} min"`).

### `services/reviews.ts`
- **Type**: `ReviewDto` — `{ id?, bookingId, userId, serviceProviderId, rating, serviceQualityRating?, communicationRating?, timelinessRating?, valueRating?, title?, comment?, approvalStatus?, declineReason?, createdAt?, photos? }`. **GET also embeds read-only nested includes** `user` (booker: id/userName/photos — **no `email`**, slimmed 2026-06-22; AdminReviews guards a blank email), `serviceProvider` (id/name/photos), and `booking` (id/state/bookingFrom/bookingTo) — used by the admin moderation UI to render a review card from one list call. (Write DTO also accepts an optional `serviceId`.)
- The four **per-category sub-ratings are non-nullable server-side** — `createReview` defaults any missing one to the overall `rating`.
- **Reviews are admin-moderated**: read carries `approvalStatus` (ApprovalStatus 0=Pending, 1=Approved, 2=Declined) + `declineReason`. Public screens (ProviderDetail) fetch with `approvalStatus: Approved`. Admin moderation endpoints are **wired** via `services/admin.ts` (`approveReview`/`declineReview`/`approveReviews`) → AdminReviewsScreen: `POST /admin/reviews/{id}/approve` (verified live → 200), `/admin/reviews/{id}/decline` (`{ reason }`), `/admin/reviews/approve` (bulk `{ ids[] }`).
- `getReviews(params?)` → GET `/api/reviews` (auth) → `ReviewDto[]`. Params: `serviceProviderId`, `userId`, `bookingId`, `rating`, `approvalStatus`, `page`, `perPage`.
- `createReview(review)` → POST `/api/reviews` (auth) → `ReviewDto`. **`bookingId` must reference a real, existing booking** — the API validates the FK and rejects otherwise. So reviews can only be created after a booking exists.
- **`comment` is REQUIRED and must be ≥ 10 characters** (verified live 2026-08-10: absent/null/empty → 422 "An explanation of your experience is required."; 1–9 chars → 422 "The explanation must be at least 10 characters long."). `ReviewModal` enforces this (`MIN_COMMENT_LENGTH`) — it used to advertise the comment as optional, so the most natural review (stars only) was always rejected with a message the user had no field to fix.

### `services/bookings.ts`
- **Types**: `BookingDto`, `BookingViewModel`, `CreateBookingInput`. Exported enum maps: `BookingState` (0=Upcoming, 1=Completed, 2=Cancelled, 3=Accepted — set on confirm, 4=InProgress — set on start-service), `BookingStatusType` (0=ServiceRequestedByUser … 5=PostPayment, 6=DeclinedByProvider, 7=CancelledByUser), `PaymentType` (0=Cash, 1=Card, 2=BankTransfer, 3=Wallet).
- **`bookingToViewModel(dto)`** — flattens a booking (with its nested `serviceProvider`/`service`/`pet`/`user` includes) into `BookingViewModel` for display. `statusLabel` (`BookingStatusLabel`: 'upcoming'|'booked'|'in-progress'|'completed'|'cancelled') is derived from `state` — Accepted → 'booked', InProgress → 'in-progress'; the non-terminal three are exported as `ACTIVE_STATUS_LABELS` (MyBookings groups them under the Upcoming tab; Past = completed/cancelled only). Localized display text comes from `tEnum('bookingState', …)` (3 reads "Booked" — booker-facing). `clientName`/`clientEmail`/`clientAvatar` come from the populated `user`.
- `getBookings(params?)` → GET `/api/bookings`. Params: `userId`, `serviceProviderId`, `serviceId`, `petId`, `state`, `currentStatus`, `bookingFrom`, `bookingTo`, `page`, `perPage`. GET responses include populated nested `serviceProvider`, `service`, `pet`, **`user` (the booker: `id`/`userName`/`photos` only — `email` was removed from `UserInfoReadDto`, verified 2026-06-22; phone never carried, B1)**, `review`, and **`location`** (`{ pickupAddressId, leaveOverAddressId, pickupAddress, leaveOverAddress }` — the persisted pickup/drop-off addresses, **B2 resolved**). The old top-level `pickupAddress`/`leaveOverAddress` are gone; `getBooking`/`getBookings`/`createBooking` backfill them top-level from `location` via `withResolvedAddresses()` so existing consumers (BookingDetails, LiveSession) read them unchanged.
- **`bookingFrom`/`bookingTo` are range filters (verified live)**: passing a day's start/end ISO strings returns only bookings within that window — this is the building block for slot availability.
- **Slot windows come from `GET /api/services/{id}/availability` (server-derived).** BookServiceScreen fetches the selected day's windows (`getServiceAvailability`, date-only params) — each `{ from, to, remainingCapacity }` already factors in the provider's real bookings — and builds a back-to-back slot grid inside them: slot length **and** stride are the chosen pricing option's `durationMinutes` when the service defines options, else 1h. A slot is unavailable when it's in the past, or locally-added appointments have filled the window's `remainingCapacity`. The calendar grays out weekdays with no `schedules[]` entry (`schedules[].day` is .NET DayOfWeek 0=Sun…6=Sat, matching JS `getDay()`) via DatePicker's `isDateEnabled`, applied only when the service has ≥1 schedule. The server re-validates schedule fit + capacity on create (422 via `parseApiError`).
- `getBooking(id)`, `createBooking(input)`, `cancelBooking(booking, reason?)`, `deleteBooking(id)`.
- **`note`** (feedback 2026-10-21) — the customer's note for the provider, up to 1000 characters, on `BookingDto` and `CreateBookingInput` (`toCreateBody` sends it trimmed, blank as `null`). The booking form's "Notes for the provider" box puts one note on every appointment it adds; Review shows it per appointment, Booking Details to both sides, and NewRequests as the owner's notes. A group request's note is carried onto the booking it becomes by the server.
- **Lifecycle transitions are POST-only — the write DTO no longer carries `state`/`currentStatus`.** `BookingDto` (write) has neither field, so the generic PUT **cannot** move a booking through its lifecycle; every transition goes through a dedicated endpoint: `confirmBooking` / `declineBooking` / `startBookingService` / `endBookingService` / **`cancelBooking` → `POST /bookings/{id}/cancel`** (sets state=Cancelled, currentStatus=CancelledByUser; `reason` required, **≥10 chars** — blank/short falls back to a generic, same rule as decline). There is no booking-edit helper at all: `PUT /api/bookings/{id}` is the customer's own edit, **only while the booking still awaits the partner** (`ServiceRequestedByUser`, not expired; 422 otherwise), and the customer can't change. No screen edits a booking; a change after confirmation is a cancel and a new booking.
- **A booking's money is server-owned — `basePrice`/`discountAmount` are IGNORED on write** (2026-08-06). The server derives both from the booked service (or the chosen pricing option) on create, keeps the row's values on update (preserving a provider's adjust-price) and re-derives only if the booking is re-pointed at another service; `totalPrice` is recomputed from them plus the add-on lines. `POST /bookings/{id}/adjust-price` is the only override, and it's provider-only. They stay on `CreateBookingInput` because the quote returns them and the read carries them back — but never treat a locally-computed price as authoritative. (Before the fix the client's numbers were trusted whenever the service had no live promotion: a 100 RSD service could be booked for 1, and omitting the field stored 0.)
- **`priceCurrency` is server-stamped** from the booked service's provider (`ServiceProviderDto.currency`, default EUR); a client-sent value is ignored, so `createBooking` sends `null`. Render every booking amount through **`formatMoney(amount, currency)`** (see **Money & Currency** below; still re-exported from `services/bookings.ts`). **Never hardcode a `$`.**
- **Payload rounding:** every outgoing booking payload (`createBooking` / `createBookings` POST) is passed through `round2Payload()` before `JSON.stringify` — it deep-rounds **all** numbers to ≤2 decimals (`basePrice`/`discountAmount`/`totalPrice`, etc.) **except `latitude`/`longitude`, which keep full precision** (2-decimal coords would shift a point ~1km). Integers (ids/enums/flags) round to themselves. So no price/distance is ever sent with >2 decimals, while address coordinates stay exact.
- **Add-on selection is an ARRAY OF IDS — no flags, no amounts, no distances.** The write DTO carries `additionalServices: { additionalServiceId }[]`, each naming one entry in the booked service's catalog (build it with `toBookingSelection()`); the old `includePickup`/`includePetReturn`/`includeSpecialNeeds` booleans and the single `distanceKm` are gone. On update the array is the **desired full set**, so a deselected extra loses its line entirely. On READ the same field comes back **enriched** as `BookingAdditionalServiceReadDto[]` — `{ additionalServiceId?, name, chargeType, distanceLeg?, price, baseFee?, perKmFee?, distanceKm? }`, frozen at the moment the booking was priced. A per-distance line therefore carries the fees **and its own leg's distance** behind its amount, so a screen can render "200 + 8.4 km × 50 = 620" without recomputing anything (and keeps rendering it correctly even if the provider later re-prices the catalog entry). `addOnsTotal` / `depositAmount` / `totalPrice` are read-only server output — a client-sent `totalPrice` is recomputed. Addresses persist and round-trip (BACKEND_GAPS B2 resolved 2026-06-22): inline `location.pickupAddress`/`leaveOverAddress` are saved and returned under `location.*` on GET, and `withResolvedAddresses()` mirrors them back top-level for consumers.
- **Booking pricing is SERVER-SIDE, end to end — the client measures nothing (2026-08).** Both trip legs are routed by the backend (`TripDistanceResolver` → Google Routes API v2 → OSRM → great-circle ladder) from the addresses under `location`, and each leg is measured **in the direction it's driven** (provider → customer for the pickup, customer → provider for the return), so a booking with different pickup and drop-off addresses bills two genuinely different distances. The formula (`baseFee + perKmFee × max(0, min(km, maxDistanceKm) − freeDistanceKm)`; `maxDistanceKm` **caps billable km, it does not reject the booking**) is applied there and **must not be mirrored here**.
  - **To show a price before the booking exists, call `getBookingQuote()` (`POST /api/bookings/quote`, `services/booking-quote.ts`)** with the same body `createBooking` will send. It runs the identical pricing code, persists nothing, and returns `{ bookingFrom, bookingTo, basePrice, discountAmount, pickupDistanceKm, leaveOverDistanceKm, additionalServices[], addOnsTotal, totalPrice, depositAmount, priceCurrency }`. `bookingTo` is echoed because a `pricingOptionId` makes the server derive it. A null `pickupDistanceKm`/`leaveOverDistanceKm` means that leg wasn't measurable (no address or no resolvable coords) — the cue that a per-distance extra is showing base fee only.
  - The quote is deliberately **permissive** where a create is strict: an extra the service doesn't offer is skipped rather than rejected, and schedule/capacity rules don't run (the user is still choosing). **A successful quote promises the price, not that the create will succeed.**
  - **Never send a distance.** `distanceKm` isn't on the write DTO, and the server discards a non-admin's override anyway: declaring the distance is declaring the price (0 km on a "200 + 50/km" pickup turns 1200 into 200).
  - Why it moved: the client used to geocode the service address, route to the picked point with Google Directions, then apply its own copy of the surcharge formula. Directions only worked in the web bundle, so **native silently priced on straight-line distance** — a different price per platform, and neither guaranteed to match the charge. `services/directions.ts` and the surcharge helpers in `services/distance.ts` were deleted with it.
- **`confirmBooking(id)` / `declineBooking(id, reason?)`** → `POST /bookings/{id}/confirm` / `/decline` — the provider accept/decline used by NewRequests. **Server-guarded (verified live): only bookings still in ServiceRequestedByUser can be confirmed/declined** (422 otherwise). Confirm sets currentStatus=1; decline sets state=Cancelled, currentStatus=6 (DeclinedByProvider) and stores the reason as `cancelReason`.
- **`startBookingService(booking)` / `endBookingService(booking)`** — dedicated lifecycle endpoints for the LiveSession screen (POST, id-only, no body — same shape as confirm/decline): Start → `POST /bookings/{id}/start-service` (→ `currentStatus = ServiceStarted (3)`), End → `POST /bookings/{id}/complete-service` (→ `ServiceEnded (4)`). **Server guards:** start 422s `"A service can be started at most 30 minutes before its scheduled start time."` (window widened from 15 to 30 min in 2026-07 as the provider's head-out lead for live tracking; `START_LEAD_MS` in LiveSessionScreen matches). **Timezone skew fixed (2026-07):** the backend now measures this window — and the booking lead-time rule and reminder offsets — against a wall-clock "now" in its configured business timezone (`IBookingWallClock`, default Europe/Belgrade), not `UtcNow`, so the FE's local-parse Start gate and the server agree (previously they disagreed by the UTC offset — 2h in CEST) and complete requires status `ServiceStarted` — LiveSession surfaces those messages via `parseApiError`. End can still 500 on the completion email for an invalid recipient like the seed `admin` (BACKEND_GAPS B4) but the status persists — LiveSession re-fetches on error to confirm. Pickup/drop-off *completion* is local-only (no backend field — BACKEND_GAPS B7). **Wired 2026-10** as `adjustBookingPrice(id, basePrice, currency)` → NewRequests' "Adjust price" (service price only, declared currency): `POST /bookings/{id}/adjust-price` (`{ basePrice?, discountAmount?, additionalServices?, currency? }` → recomputed booking) — `additionalServices` is per-line price overrides, each naming a line by the `id` the booking read DTO shows for it. All fields optional; omitted lines keep their price, and the *selection* itself is changed by a booking update instead.
- **Live GPS tracking (wired 2026-07):** `services/live-location.ts` (wire types + `getLiveLocation(bookingId)` → `GET /api/bookings/{bookingId}/live-location`) and `services/location-hub.ts` (SignalR connection factory for `/hubs/location` — the JWT goes in the `?access_token=` query param via `accessTokenFactory`, mirroring `apiAuthFetch`'s refresh flow; `@microsoft/signalr` dependency). Hub events: `LocationUpdated` (ping), `TrackingStarted`/`TrackingEnded` (`{ bookingId, sessionId }` when the session opens/closes — subscribing is allowed before the session opens). Hooks: `useLiveLocationWatcher(bookingId)` (booker: subscribe + REST backfill on mount/reconnect, trail capped at 500 points) and `useLocationSharing(bookingId)` (partner: `expo-location` `watchPositionAsync` native / `navigator.geolocation.watchPosition` web → `PushLocation`; foreground-only). LiveSession renders `LiveDirectionsMap` (native `react-native-maps` / web map built once and mutated in place per ping — see `services/web-map.ts`) for the booker on services with `details.supportsLiveTracking`, and streams GPS in partner mode while a tracked service runs. `recordedAt` is a true UTC instant — never read it with the naive `parseBookingDate` helpers.
- **Pricing options on bookings (2026-07):** the write DTO carries a nullable **`pricingOptionId`** and the read DTO echoes it plus a nested `pricingOption`. **Required when the booked service defines `pricingOptions`** (422 `"This service defines pricing options; PricingOptionId is required."` otherwise — on PUT too); must reference an option **of the booked service**. With an option set the server **derives `bookingTo` (= `bookingFrom` + `durationMinutes`) and `basePrice` (= option price, active discount applied) itself** — the client-sent values are ignored. BookService requires an option pick when the service has any (slot length + stride follow the option's duration instead of the 1h grid); ReviewBooking sends `pricingOptionId` per appointment.
- **Request-vs-schedule rule**: a booking with `currentStatus = ServiceRequestedByUser` is a *pending request*, not an appointment. `buildScheduleFromBookings` (my-schedule utils) excludes those in partner mode — they only appear on the partner's schedule after Accept. Users still see their own pending requests in user mode.
- **`deleteBooking` (BACKEND_GAPS B6 resolved 2026-06-22)**: deleting a transitioned booking now returns 204 — the `BookingStatuses` audit rows cascade-delete (previously 500 on `FK_BookingStatuses_Bookings_BookingId`). No UI currently calls it.
- **`bookingFrom`/`bookingTo` are naive wall-clock, not UTC** — the API serializes them with a `+00:00` suffix (e.g. `"2026-06-18T13:00:00+00:00"`) but the value means 13:00 **local**, not 13:00 UTC. **Never `new Date(booking.bookingFrom)` directly** — that converts from UTC and shifts the time by the device offset. Read every booking time with **`parseBookingDate(iso)`** (drops the offset → local wall-clock) and write/serialize one with **`formatBookingDate(date)`** (local `Date` → naive `"YYYY-MM-DDTHH:mm:ss"`, no offset) so created bookings round-trip. Both are exported from `services/bookings.ts`; applied across BookService (slots/overlap/day-filter/create), ReviewBooking, NewRequests, LiveSession (+ CountdownTimer), my-schedule, and `bookingToViewModel`. The backend honors the same convention on its side since 2026-07: rules comparing booking times to "now" (start-service window, lead time, reminders) use its configured business-timezone wall-clock (`IBookingWallClock`, Europe/Belgrade), so the naive values and the server’s clock live in the same wall-clock space. NOTE: live-tracking `recordedAt` timestamps are TRUE instants — never use these helpers on them.

### `services/payment-methods.ts`
- **Type**: `PaymentMethodDto`. Enum `PaymentMethodStatus` (0=Active, 1=Removed).
- `getPaymentMethods(userId)` → GET `/api/payment-methods?UserId=` — **filters to Active only**.
- `createPaymentMethod(method)`, `deletePaymentMethod(id)`.
- **`providerPaymentMethodId` is required** on create (non-empty) — 422 otherwise; `provider` likewise.
- **An explicit `null` on `cardHolderName`, `cardBrand`, `cardLast4` or `providerToken` returns a 500** with an opaque body (verified live 2026-08-10) — the columns are not nullable, though the fields are optional. Omitting the key is fine. `createPaymentMethod` strips null/undefined keys (`withoutNulls`) so no call site has to know the difference.
- ReviewBookingScreen auto-creates a default placeholder payment method (synthetic `providerPaymentMethodId`) when the user has none, so bookings can be created before a real gateway exists.
- **Saved cards (2026-10):** Settings → **Payment methods** (`PaymentMethodsScreen`, `/account/payment-methods`, hidden for managed partners) lists, adds and removes cards; the pay sheet on Booking Details uses the same list. Cards are added through `components/shared/AddCardForm` — Luhn-checked number, expiry, CVC — and stored as **brand + last four + expiry only** with `provider: 'mock'` (the number and CVC never leave the form). `provider: 'manual'` rows (the placeholder above) are filtered out of both lists: they are a booking reference, not something to pay with. The backend keeps one default per user. Display a card with `cardLabel(card, t('payments.card'))` from `services/payments.ts`.

### `services/payments.ts` — booking payments (mock gateway)
- `getPaymentSummary(bookingId)` → GET `/payments/bookings/{id}/summary` → `{ currency, totalPrice, depositAmount, amountPaid, amountRefunded, balanceDue, payments[] }` (customer, the booking's provider, admin). `payBooking(bookingId, PaymentPhase.Deposit | PaymentPhase.Balance, paymentMethodId)` → POST `/payments/bookings/{id}/pay` — the **server computes the amount**; the body has none. Note the route has no `/api` prefix.
- UI: `screens/booking-details-screen/components/BookingPaymentPanel` under the bill — deposit / paid / refunded / still to pay, the payment history (refunded rows struck through), and for the **customer only** "Pay deposit" (confirmed, deposit outstanding) and "Pay the rest"/"Pay in full" (any status in `BookingWorkflow.AcceptsPayment`, mirrored as `PAYABLE_STATUSES`). The pay sheet picks a saved card or adds one. A request still awaiting the provider shows "You can pay once the provider confirms".
- **The 2026-10-15 money rules** (backend `docs/pricing-and-payments.md`): cancelling is free until the deposit is paid, after which the customer's cancel or no-show **keeps the deposit** and refunds the rest (`DepositRetained` 33, `CustomerNoShow` 34); a partner declining or calling off refunds everything (`PaymentRefunded` 31); an expired booking is refunded by the sweep (`ExpiredBookingRefunded` 32). All four invalidate `payments` + `bookings` and open the booking. A booking write invalidates `payments` too (`services/cache.ts`), since these transitions move money.
- **Deposit before the start:** a card booking with an unpaid deposit can't start — the panel tells the customer at Pay deposit and the partner "Waiting for the customer's deposit"; `awaitingDeposit()` in `services/bookings.ts` mirrors the server rule, and Live Session's Start re-reads the booking before refusing.
- **Cash:** no card Pay buttons and no deposit line on a cash booking; the customer is told to pay in person, and the partner gets "Mark as paid in cash" (`recordCashPayment`, POST `/payments/bookings/{id}/cash-received`, once the service has started). Cash rows read "Paid in cash". A kept deposit reads "Kept by the provider".
- **Partner actions on Booking Details:** "Cancel booking" on a confirmed booking (`declineBooking`, a reason required) and "Customer didn't show" (`markNoShow`) from the start until a day after the end (`canMarkNoShow` mirrors `BookingWorkflow.CanMarkNoShow`); the no-show action is on Live Session too. The customer's cancel prompt says the deposit stays when it was paid, and checkout states the policy (`reviewBooking.cancellationPolicyDeposit` when the service asks a deposit).
- Card processing is a mock (every charge succeeds, no money moves). With a real provider: replace `AddCardForm` with the provider's hosted card element and keep the rest.

### `services/legal.ts` + `screens/legal-screen` / `screens/help-screen`
- Terms of Service and Privacy Policy are a **placeholder draft** in i18n (`legal.termsS1..11Title|Body`, `legal.privacyS1..9…`, en/sr/ru), rendered by `LegalScreen` at `/legal/terms` and `/legal/privacy` (both stacks — readable signed out). `LEGAL_VERSION` is sent with sign-up and stored on the account (`acceptedTermsVersion`); **bump it, and `LEGAL_UPDATED`, whenever the text changes** (and update `LEGAL_SECTION_COUNTS` when a document gains a section; `__tests__/legalSections.test.ts` checks every numbered section in all three languages). Terms 9 "Community" and Privacy 2, 4, 5 and 6 describe the health records (Community FE-L2, version `2026-12-03-draft`). FE-L1 (version `2026-12-03-draft-2`) widened Terms 9 to the whole Community (guidelines, moderation, report and block, notices about unlawful content), added Terms 10 "Adoption" (free, 18+, companion animals only, PetBooker hosts and passes contacts but is no party), moved "Changes and contact" to 11, and amended Privacy 2, 4, 5, 6, 7 and 9 for adoption and moderation; the forum (FE-L3) amends them the same way. **`LegalDocument` passes `{email}` to every section**: the support address when `EXPO_PUBLIC_SUPPORT_EMAIL` is set, else `legal.supportChannel` ("Help & Support in Settings"). **The address is required before adoption or the forum goes live** (App Store 1.2, notices from people without an account): `__tests__/communityGoLiveGates.test.ts` fails once `COMMUNITY_LIVE.adoption` or `.forum` is on while any `eas.json` profile lacks it or `docker-compose.web.yml` doesn't require it with `:?`. It stays optional until then, because no address exists yet (review-later.md OWN-1). **Nothing here waits for the lawyer**: the team drafts, and every drafted passage is listed for review in the backend's `docs/community/review-later.md`.
- `components/shared/LegalAgreement` is the one control for agreeing: a checkbox + sentence with links to the documents (`docs`: both / terms; `prefixKey`: the sign-up, partner-application or invite wording). Required on Register and the partner application; a plain notice on Accept Invite. Checkout links the terms under the cancellation policy; Settings and Help link both.
- `HelpScreen` (`/help`): FAQ, the support contact when `services/support.ts` has one, and the legal links.

### `services/group-booking-requests.ts` — Group requests ("ask several providers at once")
A pet owner sends **one** service request to several providers; the **first to accept** gets an
ordinary confirmed booking on one of their own services, and the request closes for everyone else.
Backend rules: `PetBookerBackend/docs/group-booking-requests.md`.
- **Audience**: `SelectedProviders` (the owner ticked providers in the list or on the map — each
  pick sends `{ serviceProviderId, serviceId }`, the service being the row they ticked) or
  `AnyEligible` (the "Send to every matching provider" checkbox — nothing is ticked; the create body
  carries the **browse filters** instead: `minPrice`/`maxPrice` (+ `currency`, stamped by
  `declaredWriteCurrency()` in the service function), `minRating`, `acceptedSpecies`, `onSaleOnly`,
  `requiredAddOnNames`). The server resolves that audience **live**, so a provider who joins later
  still sees it. The create screen maps its filters to these exactly as SearchScreen maps its own,
  so the candidates on screen and the server's audience agree.
- **A request is not a booking** and is **never edited**: the owner can only cancel it while it is
  open. Fulfilled → `bookingId` is the booking to open. `Expired` is derived server-side.
- **Lists are server-paged** (`usePagedList`, `resource: 'group-booking-requests'`); tab badges come
  from `countGroupBookingRequests` (one-row requests). Provider views: `Inbox` (Open tab) and
  `Answered` + `response` (Accepted / Declined tabs).
- A provider's row is **redacted** (their own recipient row only, the `city` not the street until
  the booking is theirs) and carries `myEligibleServices` — exactly what the accept dialog offers,
  with `pricingOptions` (a non-empty list means a duration must be picked).
- Accept/decline/cancel are POSTs; a lost race answers 4xx with "This group request is no longer
  open." — the screen shows it and reloads the list.
- `bookingFrom`/`bookingTo` are naive wall-clock like a booking's (`formatBookingDate` /
  `parseBookingDate`).
- `ensurePaymentMethodId(userId, paymentType)` (`services/payment-methods.ts`) is shared with
  ReviewBooking: a request needs a real PaymentMethod (the booking it becomes carries it).

### `services/admin.ts`
- Admin-only (Admin role enforced server-side via the Bearer token).
- `approveServiceProvider(id)` → POST `/admin/service-providers/{id}/approve` — sets the provider's `approvalStatus` to Approved.
- `declineServiceProvider(id, reason?)` → POST `/admin/service-providers/{id}/decline` (`{ reason }`) — sets `approvalStatus` to Declined and stores `declineReason`. **This is the admin "Reject" action** (it keeps the record; the old delete-as-reject workaround is gone). The admin Rejected tab shows providers with `approvalStatus === 2`.
- `approveCertificate(certificateId)` → POST `/admin/certificates/{id}/approve`.
- `declineCertificate(certificateId, reason?)` → POST `/admin/certificates/{id}/decline`.
- `approveReview(id)` → POST `/admin/reviews/{id}/approve`; `declineReview(id, reason?)` → POST `/admin/reviews/{id}/decline` (`{ reason }`); `approveReviews(ids[])` → POST `/admin/reviews/approve` (bulk `{ ids }`). These power AdminReviewsScreen (review moderation).

### `services/stats.ts`
Server-side dashboard aggregates — `GET /api/stats/*` (auth; the admin group also requires the Admin role). **Unlike every `/api/*` list endpoint these return a plain object/array, NOT a pagination wrapper** — do not use `extractPageItems`.
- **Use these instead of fetching lists and summing in JS.** They aggregate over the FULL dataset; the client-side roll-ups they replaced fetched a capped page (`perPage: 500`/`200`) and silently under-reported once the data outgrew it.
- Money fields come with a sibling **`currency`** — render via `formatMoney(amount, currency)`, never a hardcoded symbol.
- **Admin**: `getAdminOverviewStats()` → `{ currency, totalRevenue (all-time), revenueThisMonth, servicesScheduled, newPartnersThisMonth, activePartners }`; `getAdminBannerStats()`; `getAdminRevenueByServiceType()` → one row per `ServiceProviderType` **including zero-amount ones** (filter before charting), each `{ serviceType (English name), serviceTypeValue, amount }`.
- **Provider**: `getProviderOverviewStats(id)` → `{ currency, totalEarningsThisMonth/AllTime, totalClients, newClientsThisMonth, totalAppointments, appointmentsThisMonth, upcomingAppointments, pendingRequests, inProgressAppointments, completedAppointments, averageRating, totalReviews, activeServices }`; `getProviderEarnings(id, months)`; `getProviderLatestReviews(id, take)` (**approved reviews only** — full `ReviewDto[]` with the nested includes); `getProviderRecentActivity(id, take)`.
- **User**: `getUserOverviewStats(userId)`, `getUserSpending(userId, months)`, `getUserRecentActivity(userId, take)`. **No screen consumes the user group yet.**
- **Platform**: `getPlatformStats()` → `{ currency, activePartners, averageProviderRating, totalReviews, averageMonthlyPartnerEarnings, earningPartners, earningsWindowMonths }`. The **only stats route a plain customer can read** (User + ServiceProvider groups, added 2026-08-12 for the BecomePartner pitch), which is why it carries aggregates only — no revenue total, booking volume, or per-account figure. **Guard each figure on its backing count**: `averageProviderRating` is 0 when `totalReviews` is 0 and `averageMonthlyPartnerEarnings` is 0 when `earningPartners` is 0, and both zeros mean "no data yet", not a measurement. Earnings = each *earning* partner's captured payments over the trailing `earningsWindowMonths` ÷ that window, averaged across them (idle partners are excluded so a new signup can't drag the figure to zero).
- `MonthlyAmount` (`{ year, month (1-based), amount }`) series are oldest-first and zero-filled; **`monthOverMonthChangePct(series)`** derives the ±% badge (null when there's no non-zero prior month).
- `ActivityEntry.occurredAt` is a **true UTC instant** — read it with `new Date()`, never `parseBookingDate`. Its `description` is backend English free text, so screens rebuild the label from `status` via `t()` instead of rendering it.
- **CAUTION — `/admin/banner` is activity, not a moderation queue (verified live 2026-07-27):** `newReviews` still counted a review after it was approved, and `newRequests` did not match the pending-application count. For "N pending" badges that link to a moderation screen, query the queue directly with the ApprovalStatus filter (`getServiceProviders({ approvalStatus: Pending })` / `getReviews({ approvalStatus: Pending })`) — that's what AdminDashboardScreen does.

### `services/messages.ts` + `services/message-hub.ts`
Direct customer↔provider messaging, **wired 2026-08-12** against `/api/chat/*` + `/hubs/chat`. Note the `chat` segment: the routes are NOT `/api/conversations` (an earlier spec in this repo assumed that — they never existed under that path).
- **A conversation is the customer↔provider pair**, one row per pair forever (get-or-create), with `serviceId` recording which service the customer opened it from — subtitle context, not a scope, refreshed when they open the chat from a different service. Rebooking reuses the same thread with its whole history.
- **`GET /api/chat/conversations` takes NO owner parameter.** The server scopes the inbox to the session and merges both sides for a partner (a customer of other providers as well as a provider). It also resolves `counterpartName`/`counterpartAvatarUrl` per row, so one shape serves both inboxes. Rows arrive already ordered by activity — don't re-sort.
- **Bubble side comes from `sender` (0=customer, 1=provider) compared with the conversation's `viewer`, NEVER from `senderUserId`.** A company-managed ProviderProfile account has no `Domain.User`, so `senderUserId` is null on its messages and an id comparison renders every one of them as the customer's. `senderUserId` is audit data.
- **History is keyset-paged**, not page-numbered: `GET .../messages?before={oldestIdYouHold}&limit=` → `{ items (oldest→newest), nextBefore, hasMore }`. A message arriving mid-scroll would shift an offset page boundary and repeat or skip a line.
- **Whether the composer is open is the server's call, in `conversation.access`** (`ChatAccessDto`): any live booking → open and unbounded; 14 days after a service (extended by leaving a review); 3 days after a cancellation; otherwise a **bounded pre-booking enquiry** against an approved provider — `remainingEnquiryMessages` (default 3) until they reply, and their reply resets it. **Never re-derive the rule client-side** — render `access` and let a 401 be impossible. A closed thread is read-only, never hidden (`ComposerLockedNotice`); reasons map to `messages.locked*` strings.
- **Two hub events per message, and the difference matters**: `ChatMessageReceived` goes to the thread group, which a screen must join via `SubscribeToConversation` (server-authorized); `ChatInboxUpdated` goes to the caller's identity group, joined automatically from the JWT on connect, and is **recipient-only** — that is the one that drives the badge, so a user's own sends can never inflate it. Plus `ChatMessagesRead` (`{ conversationId, reader, upToMessageId, readAt }` — `reader` is a participant enum, not a user id) and `ChatTypingChanged`.
- `sentAt`/`readAt` are **true UTC instants** — read with `new Date()`, never `parseBookingDate`.
- **The thread on screen is claimed in `services/active-conversation`**, and *both* hubs honour it: the chat hub's toast and the notification hub's `NewChatMessage` toast skip it (the backend files one every time a thread goes 0 → 1 unread, which an open thread does on every arrival), and the split view's inbox row for it never shows an unread pill (`useConversationsInbox(openConversationId)`).
- **Missed pushes are not replayed.** After a reconnect (or a first connect that had to retry) `MessagesContext.subscribeToReconnect` fires: the open thread re-reads its newest page and merges it by id, and the inbox reloads.
- Outgoing ticks: single grey = sent, double **blue** = read (`MessageBubble`) — not the brand green, which is the bubble's own colour.
- **In a browser, Enter sends and Shift+Enter adds a line** (`MessageComposer.onKeyPress`, web only; an IME still composing keeps Enter). A multiline field never fires `onSubmitEditing` on Enter there, so without it a message could only be sent with the mouse. Phones keep their keyboard: return adds a line, the button sends.
- The badge is `GET /api/chat/unread-count` (one indexed call), not a sum over a fetched page. Entry points: the Home header chat icon, the Partner Hub "Messages" tile, Profile → Messages, "Message provider" on ServiceDetail, the chat action on an upcoming booking, **"Message provider" / "Message customer" on Booking Details** (whichever side reads it; not for an admin, nor once the booking is cancelled or expired), and **a Message button on each partner request card**. The last two open the thread by `bookingId` (`POST /api/chat/bookings/{id}/conversation`, either side) — the provider's only way to start a conversation, since the booking names the customer.
- **The web design draws the open thread with the inbox beside it on the right** (`MessagesSplitView`) — the right, because the sidebar already runs down the left edge — with the most recent thread preselected; the phone pushes the thread over the list. Both message routes render it, so a thread reached from a notification looks like one reached by clicking. The thread itself is `components/ChatThread` in every case — the screens only pick the frame (`embedded`). See the Screens Reference rows below.

### `services/push-registration.ts` + `hooks/usePushNotifications.ts`
Device push, **wired 2026-08-12**. On the web, `push-registration.web.ts` and `usePushNotifications.web.ts` replace both modules with no-ops, so the browser bundle never imports expo-notifications (its import alone warned on every page). This is the only channel that reaches a user whose app is CLOSED — SignalR (`NotificationsContext`, `MessagesContext`) needs a live connection and goes quiet the moment the app backgrounds, so on the packaged mobile build this is what makes notifications actually arrive.
- **Expo Push**, not FCM/APNs directly: the backend POSTs to Expo's relay and EAS provisions the Apple key / Firebase credentials at build time, so neither end stores them. Tokens look like `ExponentPushToken[...]`.
- `usePushNotifications(navReady)` is mounted **once in App.tsx**, not in a screen: a cold start from a notification arrives before any screen exists, and `getLastNotificationResponseAsync()` is the only way to see it (it is not delivered as an event).
- **Registration upserts on a stable `deviceId`**, so a reissued token updates the row instead of accumulating dead siblings. Sign-out sets `isEnabled: false` rather than deleting — otherwise a shared handset keeps buzzing with the previous account's messages.
- **No-ops on web and on simulators** (`Platform.OS === 'web'`, `!Device.isDevice`) — Expo's token API throws off-device, and web push needs a service worker + VAPID keys neither end has. Every entry point returns quietly, so the web bundle behaves like a device with notifications switched off; verified that signing in on web makes **zero** `/api/user-push-devices` calls.
- **Android needs the `default` channel created before anything can show** on API 26+, or the notification is dropped silently. The id must match the backend's `Push:AndroidChannelId`.
- A **tap** goes through the shared route table in `navigation/notificationRoute.ts` (see below), and **marks its notification read** — the push data carries `notificationId`, so a user who deals with everything from the lock screen doesn't come back to a badge with nothing new behind it. Foreground arrivals are deliberately *not* routed — the badge and the live SignalR push already update the UI, and yanking someone out of what they're doing would be hostile.
- **The push toggle answers to the DEVICE, not just the account.** `UserNotificationSettings.pushEnabled` is a preference; whether anything arrives is the OS's call, and the two used to be able to disagree silently — a phone with notifications blocked showed push as ON and dropped every notification. `getPushPermission` / `requestPushPermission` / `openDeviceNotificationSettings` expose the OS side, `hooks/usePushPermission.ts` holds it as screen state, and NotificationSettingsScreen renders push as on only when **both** agree. Turning it on asks the OS first and records nothing if refused; turning it off retires this handset's token (`unregisterPushDevice`) as well as clearing the preference.
- **`usePushPermission` re-reads on `AppState` 'active'.** Every route out of a permanent denial leaves the app (Open Settings → flip → come back) and nothing tells the app it happened, so without that listener the screen keeps showing "blocked" over a permission that is now granted.
- Requires an **EAS `projectId`** for a token (SDK 49+); without one registration logs and skips.

### `navigation/notificationRoute.ts` — where a notification leads
One routing table for **both** taps a notification can get: the in-app toast/inbox row and the OS push. They are different transports — a stored notification has a numeric `type` and a `dataJson` string, a push has a flat data bag whose `type` is the enum's **NAME** (`AppNotificationDispatcher.BuildPushData` sends `type.ToString()` plus `notificationId`) — so both are normalized into a `NotificationPayload` (`services/app-notifications.ts`) and routed by `routeForPayload`. **Never route on the ids alone**: that is what let the push and the in-app tap disagree, sending a "service completed" push to the booking while the same row in the inbox offered the review modal.
- A route is a **list** of screens, so the destination gets its natural parent behind it — a thread gets `Messages`, every provider-facing screen gets the Partner tab.
- Per type: request → `NewRequests` (the screen with Accept/Decline, not the read-only recap); **group request (`GroupBookingRequested`) → `GroupRequests`**, the inbox with Accept — first come, first served; live tracking → `LiveSession`; service completed → the inbox, which auto-opens `ReviewModal` (the inbox passes `{ reviewHandled: true }` so an already-reviewed booking falls through to `BookingDetails` instead of a tap that does nothing); review approved/received → `ServiceDetail` for the service the payload names; review declined → the feed; **an approved partner application → `PartnerWelcome`**, the celebration + tour, which is the one partner decision with a screen of its own; the remaining provider/certificate decisions → the Partner hub, having none; message → `Chat`; **everything else → `BookingDetails`**, which is also the fallback for a type this build predates, so a notification added to the backend later still opens its booking rather than being swallowed.
- Community types use the plan's numbers 53–73 (`HealthRecordDueSoon` 63 so far). **A health reminder opens its record**, with the pet's timeline and the health home behind it (the payload's `petId` and `petHealthRecordId`), or the health home when it has no ids.
- `NotificationType` keys are the **backend enum's member names** — they are wire names, not labels, because `notificationTypeFromName` resolves a pushed type by looking one up. Renaming a key silently breaks push routing.
- Per-type icons live in `screens/notifications-screen/components/NotificationItem.tsx`, keyed by the same names as `Record<keyof typeof NotificationType, …>` — so **adding a type to the enum without giving it a look is a compile error**, rather than a row that quietly renders as a generic bell.

### Verified API behaviors (tested against live backend 2026-06-12)
These are confirmed quirks of the real API — keep them in mind when building DTOs/payloads:
- **All `/api/*` list endpoints return a pagination wrapper**: `{ totalItems, totalPages, currentPage, itemsPerPage, items }`. Always unwrap with `extractPageItems()`. List endpoints also accept a `Paginate` bool param.
- **Paging is bounded — `PerPage` caps at 200** (verified live 2026-08-10: `PerPage=500` answers `itemsPerPage: 200`). `Paginate=false` drops the *wrapper*, not the bound — it returns one unwrapped page of ≤200 rows. Non-positive `Page`/`PerPage` are normalised (`Page=0&PerPage=-5` → page 1 × 10), not rejected, so they no longer 500. **Raising `PerPage` is never the way to see a long list** — page it (`extractPage`/`PagedResult` in `services/http.ts`), or use a `/api/stats/*` aggregate.
- **Read/write DTO split**: every entity has a `*ReadDto` (GET) and a plain write DTO. Read-only includes/fields must not be PUT back.
- **Service Provider XOR constraint**: the API enforces *"Exactly one of UserId or ProviderProfileId must be provided, not both and not neither."* Backed by the `CK_ServiceProvider_OwnerXor` DB CHECK constraint. Sending `0` counts as "provided" → 500. For the partner-application flow, send `userId` and `providerProfileId: null`.
- **Approval is server-controlled** (`approvalStatus`: 0=Pending, 1=Approved, 2=Declined): new providers always start Pending. Admin transitions via `POST /admin/service-providers/{id}/approve` / `/decline`. Same model on certificates and reviews.
- **Provider GET returns more than the write DTO**: also includes `approvalStatus`, `declineReason`, `isApproved`, `ratingAvg` (null until reviews exist), `isApplicationPartner`, `addressId`, `createdAt`, `updatedAt`, `bookings[]`, `providerProfile`. `providerToViewModel()` maps `ratingAvg` → `rating`.
- **Service GET returns more than the write DTO**: also includes `rating`, `totalRatingNumber`, `price` (effective price after discount — prefer over `pricing.basePrice` for display), `about` (read-only mirror of `description`), `imageUrl`, `basicServiceName`, `appliedDiscountType`, `appliedDiscountAmount`, `discounts[]`, `schedules[]`, plus the embedded includes **`reviews[]`/`reviewCount`** (service-level, **approved reviews only** since backend #173, 2026-10-13 — ratings and counts likewise; the client-side Approved filter is now belt-and-braces) and `upcomingBookings[]`. These extra fields are typed as optional on `ServiceDto`. The **Home rails return this same read shape** (verified live 2026-08-10) minus those two loader-populated includes — until 2026-08-07 they served the WRITE shape, so every card field came back missing.
- **A service read carries NO provider record** — only `serviceProviderId` (verified live 2026-08-10; there is no `serviceProvider` embed, unlike the booking and review reads). A screen needing the provider's name/photo/address/verified badge calls `getServiceProvider(serviceProviderId)` as a second, fail-soft request — see ServiceDetailScreen. **Find-by-id on a service now 404s when its provider isn't Approved** (it used to be readable one id at a time while search and the rails hid it).
- **Non-nullable service details reset if omitted on PUT**: `details.acceptedSpecies` (FLAGS) and `details.maxConcurrentBookings` must always be sent — `uiToServiceDto(form, original)` round-trips them (verified live: PUT with the full shape preserves all values).
- **Creating a booking REQUIRES a valid `paymentMethodId`** referencing an existing PaymentMethod for the user. Posting with `null`/`0`/missing → 422 ("must not be empty" + "must reference a real one"). So the booking flow has a hard prerequisite: the user must have a saved payment method. Extras are picked by sending their catalog ids in `additionalServices` (see the bookings.ts section) — the server prices each one and freezes it as a bill line. `location` (write DTO: `BookingLocationDto`) is sent **inline** under `location.pickupAddress` / `location.leaveOverAddress`, and the create path now **persists it** (verified live 2026-06-22): the POST creates a real address row and the booking GET returns it under `location.pickupAddress` / `location.leaveOverAddress` (BACKEND_GAPS B2 resolved). (`/api/addresses` still exists standalone but requires a non-empty `state`; the booking flow uses the inline shape.)
- **Creating a pet REQUIRES at least one photo** — `createPet()`/`AddPetScreen` must enforce ≥1 photo before POST (currently it does not — a photoless pet 422s). The message used to name a binding wrapper (`'Request Photos' must not be empty`); since 2026-08-07 validation errors carry a **humanized, localized field label** (and the Serbian is Latin, not Cyrillic). `details[].propertyName`/`errorCode` are unchanged, so anything keying off those still works — surface the message via `parseApiError` rather than matching on its text.
- **Reads are scoped to the caller** (2026-08-06). `GET /api/pets` is **force-scoped**: a non-admin's `OwnerUserId` is overwritten with their own id, so it only ever lists your own pets (a provider reads a *booked* pet by id instead — find-by-id allows admin / the owner / a provider with a booking for that pet, and 404s otherwise). On providers, **`contactEmail` and `declineReason` are owner/admin only** on both the list and find-by-id — the admin screens still get them, a browsing user gets `null`. Certificates are public only once their provider is Approved.
- **Booking GET includes populated nested objects**: `serviceProvider` (with photos), `service`, `pet`, `user` (the booker — `id`/`userName`/`displayName`/`photos` only, **no `email`** as of 2026-06-22; show a customer to the other side with **`customerName(user)`** from `services/users.ts`, "Ana P.", never the bare `userName`), `review`, and `location` (with the persisted `pickupAddress`/`leaveOverAddress` — B2 resolved) — enough to render a booking card from a single list call.
- **Verified enum names** (`GET /enums`, re-verified 2026-07-27): `serviceProviderType` = 0:Sitter, 1:Walker, 2:Boarder, 3:PetHotel, 4:Groomer, **5:Transporter**. `bookingState` = 0:Upcoming, 1:Completed, 2:Cancelled, 3:Accepted, 4:InProgress. `petSpeciesType` (FLAGS) = 0:None, 1:Dog, 2:Cat, 4:Parrot, 8:Turtle, 16:Fish, 32:Snake, 63:All. `paymentType` = 0:Cash, 1:Card, 2:BankTransfer, 3:Wallet. `emailTemplateType` now runs 0–15 (adds 14:BookingPriceAdjusted, 15:PaymentReceived).
- **Adding a `serviceProviderType` value touches four places** — `PROVIDER_TYPE_LABELS` (`services/service-providers.ts`), the `enums.serviceProviderType` block in **all three** i18n dicts, `SERVICE_TYPES` in HomeScreen (the category pills — a missing type is simply unreachable from Home) and in AddEditServiceScreen, plus `SERVICE_TYPE_COLORS` in `hooks/useThemeColors.ts` (one colour per type, shared by the Home pills and the admin revenue bars; brand green stays on the LAST type — `pageGutter.test.ts` checks every type has its own colour).

### New backend endpoints not yet wired in the FE (added in the 2026-06 API update)
Candidates for future phases — they exist and are documented in swagger:
- ~~`GET /api/services/{id}/availability?from=&to=`~~ — **now wired** (BookServiceScreen, a month at a time).
- ~~`POST /api/bookings/quote`~~ — **now wired 2026-08** via `services/booking-quote.ts` → BookServiceScreen. Prices a prospective booking through the create's own pricing code without persisting anything; it is what replaced the client-side distance measurement + surcharge formula (see Booking pricing under `services/bookings.ts`).
- ~~`GET/POST/PUT/DELETE /api/service-schedules`~~ — **now wired** (per-day working hours for the AddEditService "Working Hours" section) via `services/service-schedules.ts`. The standalone WorkingHours screen was removed.
- **Payments — now wired (2026-10, mock gateway; see `services/payments.ts`). Historical notes:** (replaced the old `checkout-session` endpoints, verified 2026-06-22) `GET /payments/bookings/{bookingId}/summary` → `{ bookingId, currency, totalPrice, depositAmount, amountPaid, balanceDue, payments[] }` (live ledger), `POST /payments/bookings/{bookingId}/pay` (`{ phase: 0|1, paymentMethodId }`), and `GET /api/booking-payments` (records, read-only). Not yet wired — stored-card management still doesn't exist (AU2). **Rules to build against when it is wired (2026-08-07):** a booking only takes money between the provider's confirmation and the end of the service — paying a *requested* booking (the provider can still decline or re-price it) or a cancelled one is rejected, and there is no refund path; a named `paymentMethodId` must belong to the booking's customer; **paying the deposit no longer blocks cancelling** (a customer may still call off a not-yet-started booking); and the **provider may read the summary** (is the deposit in?) though only the customer/admin may pay.
- `POST /bookings/{id}/adjust-price` (`{ basePrice?, discountAmount?, additionalServices?, currency? }` — per-line overrides by bill-line id) — provider re-prices a booking, returns the recomputed booking. Not wired. `POST /api/service-additional-services` CRUD — the standalone add-on catalog endpoints; not wired either (the FE manages extras nested on the service write). `GET /api/bookings/{bookingId}/live-location` — GPS trail (`{ sessionId, sessionStatus, isActive, latest, trail[] }`) — **wired 2026-07** (`services/live-location.ts`, LiveSession live map + SignalR `/hubs/location`).
- `GET /enums/{enumName}` — single-enum getter (only the 12 registered enums; `PricingUnit`/`NotificationType` 404). `GET /api/requests` — CQRS introspection (lists available queries/commands per group); dev-only, not user-facing.
- ~~`GET /api/app-notifications` (+ mark-as-read PUT)~~ — **now wired** (in-app notification inbox) via `services/app-notifications.ts` → NotificationsScreen. Read-only on the collection (no POST in swagger — notifications are created server-side by booking/account events); `GET /{id}`, `PUT /{id}` (write DTO is only `{ id, isRead }` — server stamps `readAt`), `DELETE /{id}`. List filters: `UserId`, `IsRead`, `Type`, `Page`/`PerPage`/`Paginate`. `NotificationType` (**0..19, complete as of 2026-09** — 16 BookingUpdated, 17 ReviewReceived, 18 ReviewApproved, 19 PaymentDue were the last additions) is a swagger enum NOT exposed via `/enums` — mirrored in `app-notifications.ts`, where the keys are the backend enum's own member names because a push carries `type.ToString()`. **The server keeps chat out of the feed itself** (`NotificationFeed`/`SearchAppNotificationsQuery`: any search that does not name a `Type` filters the excluded types out, and naming one opts back in), so the client must NOT subtract them again — doing so left the bell reading low by however many unread messages the user had. The client-side `isInboxNotification` filter stays only for the row the server never sees: a live SignalR push, which arrives whatever its type. `GET/POST /api/user-push-devices` (push token registration) is wired — see `services/push-registration.ts` below. **Real-time pushes (wired 2026-07):** `context/NotificationsContext.tsx` holds one app-wide SignalR connection to `/hubs/notifications` (`services/notification-hub.ts`; the server auto-joins the caller's `user:{id}` group from the JWT — no subscribe call). Every persisted notification also arrives live as `NotificationReceived` (same `AppNotificationDto` shape): the provider bumps the bell badge (`useNotifications().unreadCount`, consumed by HomeScreen), shows a toast with the title, and fans the payload out to subscribers — NotificationsScreen prepends it to the inbox without refetching. REST stays the source of truth (count re-seeded on login/reconnect/focus). Shared hub plumbing lives in `services/hub-connection.ts` (token refresh via `accessTokenFactory`, **`startHubConnection`** + **`hubRetryPolicy`** — a failed *first* connect is retried and a reconnect never gives up; SignalR's own reconnect covers neither, and either gap left a tab silently not-live until reload — and **`withCredentials: false`** — the signalr client's default credentialed fetch is rejected by browsers against the API's wildcard CORS).
- ~~`POST /admin/reviews/{id}/approve|decline`, `POST /admin/reviews/approve` (bulk)~~ — **now wired** (review moderation) via `services/admin.ts` → AdminReviewsScreen.
- ~~`GET /api/stats/*` (10 endpoints)~~ — **now wired 2026-07-27** via `services/stats.ts` → AdminDashboard + PartnerHub. The **user** group (`/stats/user/overview|spending|recent-activity`) is wrapped but has no consumer screen yet — an obvious fit if Profile ever grows a stats block. `GET /api/stats/platform` was **added to the backend 2026-08-12** (new: `PlatformStatsDto` + `GetPlatformStatsQuery`, `[UserGroupAuth(User, ServiceProvider)]`) for the BecomePartner card — the admin group is the only other source of platform figures and a prospective partner can't read it.
- `POST /auth/provider-profiles/register` (`{ providerProfileId, password }`) — create a login account from a provider profile.
- **Still unwired** (audited against swagger 2026-07-27, 100 paths): `/api/user-pets` (user↔pet join rows, incl. `isPrimaryOwner` — pets are read via `/api/pets?OwnerUserId=` today), `/api/certificates` + `/api/photos` + `/api/provider-profiles` + `/api/booking-statuses` (managed through their parent entities instead), `/api/addresses` GET/PUT/DELETE (only POST is used), `/admin/accounts`, `/admin/groups`, `/admin/roles`, `/admin/users`, `/admin/location-sessions/{id}/retain`, `GET /files` + `POST /files/cleanup/run-now`.

### Test login
- Dev/seed admin account: identifier `admin` / password `Admin123` (use for live API testing via
  curl). Seeded by AuthApi's `AdminSeedHostedService` from the `AdminSeed` section — the value
  is `AuthApi/appsettings.Development.json` when running the API directly, and the
  `ADMIN_PASSWORD:-Admin123` compose default under `docker compose`. The seeder only runs in
  Development/Docker and demands 12+ characters anywhere else, so this account does not exist
  on a deployed environment; those get an admin via `POST /admin/accounts`.
- That account's email really is the string `admin`, which is not a valid address — which is
  why any backend path that emails it 500s (BACKEND_GAPS B4) while still persisting its write.

### Auditing the FE against the live API
The whole service layer was replayed against the running stack on **2026-08-10** — every call in
`services/*.ts`, with the FE's own URLs, params and payload shapes, as the actor that really makes
it (a registered customer, an approved partner, the seed admin). 80/81 checks passed; the failures
it found are fixed and noted above. To repeat it:
1. Bring the stack up (`docker compose up -d` in the backend repo). If requests hang or `/auth/login`
   500s, check `docker ps -a` — the `petbooker-sql` container has crashed before; `docker start
   petbooker-sql` and wait for `healthy`.
2. Register + confirm throwaway accounts over the API: `POST /auth/register`, then scrape the code
   from MailHog (`http://localhost:8025/api/v2/search?kind=to&query=<email>`) and
   `POST /auth/confirm-email`. Re-login after an admin approves a provider — `serviceProviderId`
   only lands in the JWT on the next login.
3. Retry `429`s (the auth endpoints are rate-limited), and delete what you create: bookings and
   reviews first, then services, providers, pets, payment methods, users.

Two traps worth knowing when writing such a script: an unknown **query param** binds to nothing
rather than 400ing (so a typo'd filter silently returns everything), and an explicit `null` on a
non-nullable column gives a **500 with an empty body** where omitting the key succeeds.

---

## Context Providers

### `useAuth()` — `context/AuthContext.tsx`
| Value | Type | Notes |
|---|---|---|
| `isLoggedIn` | boolean | |
| `isLoading` | boolean | True during session restore on app start |
| `isAdmin` | boolean | Derived from `currentUser.roles.includes('Admin')` |
| `isPartner` | boolean | `currentUser.groups` contains `'ServiceProvider'` (a `'Partner'` role is the fallback). `/auth/me` reports the group as soon as an admin approves, but the access token's role claims only follow on the next refresh — review S3 |
| `isProviderProfile` | boolean | A managed partner login with no `Domain.User` (`providerProfileId > 0`) — see Role checks |
| `currentUser` | `CurrentUser \| null` | |
| `signIn(accessToken, refreshToken?)` | fn | Saves tokens + calls getMe() |
| `signInWithCredentials(email, password)` | fn | Calls loginWithEmailPassword + signIn |
| `signOut()` | fn | clearTokens() + reset state |
| `refreshUser()` | fn | Re-fetches `getMe()` and updates `currentUser` (used after profile edits) |

Auth flow:
1. On app start: check `getAccessToken()` → if valid, call `getMe()` → restore session. **An expired access token is not refreshed here**, so a reload after 30 minutes lands on Login although the refresh token is valid (review S2)
2. Login: `signInWithCredentials` → save tokens → `getMe()` → `isLoggedIn = true`
3. Register: POST `/auth/register` → VerifyEmail screen (email param; the password held in memory) → `confirmEmail(email, code, password)` → signed in
4. Logout: `clearTokens()` + reset state → navigate to Login
5. Token refresh: `services/session.ts`, shared by `apiAuthFetch`, the hubs and step 1 — see **Sessions** under Key Conventions. The session ends only when the server refuses the refresh token

### `useEnums()` — `context/EnumsContext.tsx`
| Value | Type |
|---|---|
| `enums` | `EnumsData \| null` |
| `isLoading` | boolean |
Fetched once per login session. Reset to null on logout.

### `useTheme()` — `context/ThemeContext.tsx`
| Value | Type |
|---|---|
| `isDarkMode` | boolean |
| `toggleDarkMode` | fn |
Persisted per device (`services/theme-storage.ts`). Starts light until toggled — it does not follow the system scheme (review U10).

### `useToast()` — `context/ToastContext.tsx`
App-wide transient-message host. `ToastProvider` is mounted in `App.tsx` directly under `ThemeProvider` (so the toast can read the theme) and above `AuthProvider`/`EnumsProvider` (so every screen **and** those contexts can call it). Renders a top overlay (`components/shared/Toast.tsx`, themed, auto-dismiss + tap-to-dismiss, stacks up to 3, de-dupes identical messages) — full width under the status bar on a phone, a 400px card at the top right under the top bar on the web design (stretched across the window it covered the top bar's search and account menu).
| Value | Type | Notes |
|---|---|---|
| `showError(message)` | fn | Red toast — the primary API-failure entry point |
| `showSuccess(message)` | fn | Green toast |
| `showInfo(message)` | fn | Blue toast |
| `showToast(message, variant?)` | fn | Generic (defaults to 'error') |
**Convention:** action/mutation failures (save/submit/delete/approve/etc.) → `showError(getErrorMessage(e, '…'))`; fetch-on-mount failures → an inline error view in the screen body (don't also toast). See Error handling below.

### `useBookingCart()` — `context/BookingCartContext.tsx`
Several services in one checkout (feedback 2026-10-21) — **the phone design only**: a walk from one partner and a grooming from another, sent together as **one** all-or-nothing `createBookings` batch. The web design has no cart: its booking form sends what is selected straight to Review (see BookService below), and `BookingCartPill` renders nothing there. `BookingCartProvider` sits in `App.tsx` under `EnumsProvider` (it reads `useAuth()` for the account). Outside the provider the hook returns an empty cart that keeps nothing, so screens rendered on their own (tests) behave as single-service checkouts.

**The API limits requests waiting for an answer** (backend `BookingRequestLimits`, 2026-11-04): one pet may have 3 waiting for the same partner on one day, one customer 6 (whatever the pets), and 100 in all; repeating over days is fine (the weekly repeat makes one per pet per day). A refusal is a 422 with a translated message, which in a checkout names `Bookings[i]`. Signed-in writes are limited to 120 a minute per account: a 429 carries `retryAfterSeconds` and code `Error_TooManyRequests`, which `parseApiError` already shows. An account may also have 200 uploads (or 500 MB) not used anywhere yet; past that an upload is a 400 `Error_TooManyPendingUploads`. Saving the uploads (a photo, a certificate, the avatar) makes room. Since the same day the server keeps a file the avatar points at: an avatar set by Account or the sign-up photo used to be deleted by the orphan cleanup within the hour.
| Value | Type | Notes |
|---|---|---|
| `sections` | `CheckoutSection[]` | `{ service, appointments }` per service, in the order added (`screens/book-service-screen/appointment.ts`) |
| `count` | number | Appointments across the cart — BookService adds it to the 60-appointment batch cap |
| `add(service, appointments)` | fn | Merges into the service's section when it is already there |
| `removeService(serviceId)` | fn | |
| `withSection(service, appointments)` | fn | The cart plus the form's own appointments, without storing them — what "Continue to review" passes |
| `clear()` | fn | Called by Review after a successful checkout |
The cart is session-only: memory, plus the tab's `sessionStorage` (`booking_cart_v1`, keyed by account) on the web so a reload keeps it. It is never written while no account is loaded (that would wipe it during session restore) and another account's cart is never read. **Flow:** BookService's "Add another service to this booking" calls `add` and opens Search (`navigate('MainTabs', { screen: 'Search' })` — a bare `navigate('Search')` does nothing from a stack screen); `components/shared/BookingCartPill.tsx` floats on Home, Search, ServiceDetail and ProviderDetail while `count > 0` (pass `bottomOffset` above a sticky footer); the next service's form lists the cart ("Also in this booking", removable); ReviewBooking takes `{ sections }` (the older `{ service, appointments }` params still work) and renders one header, appointment list and `PriceBreakdown` per section, then the grand total.

### `useLocale()` — `context/LocaleContext.tsx`
App-wide i18n. `LocaleProvider` is mounted in `App.tsx` just inside `ThemeProvider` (above `ToastProvider`/`AuthProvider`) so every screen **and** those contexts can translate. Supports **English, Serbian (Latin — Srpski), Russian**.
| Value | Type | Notes |
|---|---|---|
| `t(key, params?)` | `(TranslationKey, {…}) => string` | Dot-path lookup, e.g. `t('login.signIn')`; interpolates `{name}` tokens from `params`. Falls back to English, then the key. |
| `tPlural(n, { one, few, many }, params?)` | fn | A counted phrase in the form its number takes (`i18n/plural.ts`, CLDR integer rules: English one/other, Serbian and Russian one/few/many — 1·21 / 2–4·22–24 / the rest, 11–14 included). The count is passed as both `{n}` and `{count}`. English repeats its plural as `few`. |
| `tEnum(enumName, value, fallback?)` | fn | Localizes an enum/lookup term by numeric value, e.g. `tEnum('serviceProviderType', svc.type)`. Falls back to the backend `name` you pass. |
| `language` | `'en' \| 'sr' \| 'ru'` | Active language. |
| `setLanguage(lang)` | fn | Persists (`services/locale-storage.ts`) + re-renders. |
| `hasChosen` | boolean | False until the user picks a language → drives the first-run chooser. |
| `isLoading` | boolean | True while the persisted language restores on app start. |

**Dictionaries live in `i18n/`**: `en.ts` (canonical shape — `TranslationDict = typeof en`), `sr.ts`, `ru.ts` (typed as `TranslationDict`, so a missing key is a **compile error** → translations stay in parity). Sections are flat string records (2-level keys `section.key`); the one exception is `enums` (3-level, keyed by enum name → numeric value → label), resolved via `tEnum`. `i18n/index.ts` exports `translate`, `tEnumLabel`, `LANGUAGES`, and the key/enum types.

**Rules:**
- **Every NEW screen, component, or feature must ship fully translatable.** Any user-facing label, placeholder, button, alert, toast, empty state, or a11y label you add goes into **all three** dictionaries (`en.ts` + `sr.ts` + `ru.ts`) and is rendered via `t()`/`tEnum()` from day one — never land hardcoded English "to translate later". The `TranslationDict` typing makes a key missing from `sr.ts`/`ru.ts` a compile error, so `npx tsc --noEmit` is the check.
- **Never hardcode a user-facing string.** Add a key to `en.ts`/`sr.ts`/`ru.ts` and render it via `t()`. Enum/lookup labels use `tEnum()` (not the pure `providerTypeLabel`/`petTypeLabel` helpers, which stay English fallbacks for non-React code).
- Validators/data arrays hold **translation keys**, resolved with `t(key)` at render (cast dynamic keys `as any`).
- Backend free-text (service names/descriptions, user notes, API error messages from `getErrorMessage`) is **not** translated — it displays as stored/returned. `Alert`/toast copy that is a literal FE string **is** translated. The backend localizes *its* strings from the **`Accept-Language`** header, which `services/http.ts` attaches automatically (see `registerApiLanguage`).
- The language chooser (`components/shared/LanguagePicker.tsx`) is shown on first run (no `onClose` → non-dismissable) and from Settings (dismissable). It uses `CountryFlag`.
- When editing an `onChangeText={(t) => …}` handler, rename the param (e.g. `(v) =>`) so it doesn't shadow the translation `t`.
- **Dates** go through `i18n/dates.ts` (`formatShortDate`, `formatFullDate`, `formatWeekdayDayMonth`, …), never assembled by hand. English is built from the month/day keys; **Serbian and Russian use `Intl`** (`i18n/intl.ts`, sr-Latn-RS / ru-RU) so the order and grammar are the language's own — "3. okt 2026.", "3 октября 2026 г." — where they used to get the English pattern with translated words ("Okt 3, 2026"). A runtime without the locale falls back to the key-built form.
- **Counted words go through `tPlural`, never `n === 1 ? one : many`.** The two-form ternary printed "2 отзывов", "2 recenzija" and "1 bookings". Keys come in `XOne` / `XFew` / `X` triples in all three dictionaries. Where the counted noun varies (a badge counting requests, messages or offers, whose genders differ), Serbian and Russian say it as a label instead: `'novo: {n}'`, `'новых: {n}'`.
- **Numbers** go through `i18n/numbers.ts`: `formatNumber` for counts, `formatKm(km, decimals)` for distances — never `toFixed()` for display, which wrote "1.15 км" beside Russian text. (Star ratings keep `toFixed(1)`.)
- **A price label leads its price**: "starting from 1,200 RSD", "от 1 200 RSD". As a suffix it read "1,200 RSD starting from".
- **Calendar names**: `i18n/index.ts` exports `DAY_KEYS`/`DAY_SHORT_KEYS`/`MONTH_KEYS`/`MONTH_SHORT_KEYS` — translation-key arrays indexed by JS `getDay()`/`getMonth()`; resolve with `t(DAY_KEYS[d.getDay()])`. Used by DatePicker and the schedule views.
- **Data keys stay English**: `WorkingHours` day keys ("Monday"…), the add-on catalog `name`s in `service-addons.ts`, `SERVICE_TYPES`/duration labels in AddEditService, and `FilterState.minimumRating`'s `'Any'` are round-trip/lookup **data** — never translate the stored value, only the display (`days.*`, `addons.*` by addon id, `providerTypeValue(label)` → `tEnum`, `shared.any`).
- Module-level helper functions that build display strings take the translate fn as their first parameter (`t: (key: any, params?) => string`) — see `bookingToRequest` (NewRequests) or `discountToPromotion` (Promotions) for the pattern.
- **Coverage**: all screens, their sub-components, and shared components are converted, ProviderDetailScreen included.

---

## Hooks

### `useLocation()` — `hooks/useLocation.ts`
Returns `{ latitude, longitude, address, loading, error }`
- Default/fallback: Belgrade, Serbia (44.8176, 20.4570)
- Web: `navigator.geolocation.getCurrentPosition()`
- Native: `expo-location` + reverse geocode → `"[streetNumber], [street], [city]"`
- Used in AddPetScreen to determine metric vs. imperial units.

---

## Navigation (React Navigation v7)

Root: Stack navigator with two branches, chosen by `isLoggedIn`.

**Signed out (a guest, app review G7):** `MainTabs` (Home, Search, Profile — the guest's sign-in page), `ServiceDetail`, `ProviderDetail`, `Login`, `Register`, `VerifyEmail`, `ForgotPassword`, `AcceptInvite`, `Legal`, `Help`. Anything else a link points at is held by `navigation/pendingDeepLink.ts` (`GUEST_PATH` lists what a guest opens directly, including every public Community path) and opened after sign-in.

**Signed in: MainTabs (bottom tab navigator) + stack screens**

Bottom tabs (see `components/shared/TabBar.tsx`) — the **mobile design's** navigation:
- `Home`, `Search` — every account with a user row (a managed business login has neither)
- `Community` — only once a Community area is live (`navigation/communityFeatures.ts`); see the Community section
- `PartnerHub` — only if `isPartner`
- `AdminDashboard` — only if `isAdmin`
- `Profile` — everyone

**At most five tabs** (`MAX_TABS`, `tabBarItems`, B22): an account that would get six (an admin who is also a partner, once Community is live) loses its `optionalTab` items first, and the Profile menu lists them (`droppedTabItems`).

On the **web design** (>=768px) that bar is replaced by `components/layout/SideNav.tsx`, which shows
every primary item (not budgeted) plus the headed groups, in `SECONDARY_GROUP_ORDER`: `community`
(Adoption / Health records / Forum, each once its area is live), `manage` (My Bookings / My Group
Requests / My Pets / Messages / Notifications / Settings), `partner` (My Schedule / Requests / Group
Requests / My Services / Promotions / Business profile / Time off) and `admin` (New Requests /
Partners / Reviews / Bookings / Customers / Payments) — destinations that on a phone are reached
through the Profile, Partner Hub, Community and Admin screens. **Both bars read
`navigation/navItems.ts`**, so they cannot list different routes or gate them differently by role. A
child screen keeps its parent item selected through `NAV_PARENTS` / `navSelectionRoute` (a
listing's page selects Adoption). See the Responsive layout section.

Stack screens (on top of tabs):
```
ProviderDetail, ServiceDetail, BookService, ReviewBooking, BookingConfirmed,
MyPets, AddPet, Settings, BecomePartner, PartnerApplication,
ApplicationSubmitted, PartnerWelcome, Account, ChangePassword, PaymentMethods, Legal, Help, MyBookings, BookingDetails,
MySchedule, MyServices, Messages, Chat,
AddEditService, ServicePreview, Notifications, NotificationSettings, NewRequests, LiveSession,
Promotions, CreatePromotion, EditPromotion, PromotionAnalytics,
AdminNewRequests, ApplicationReview, AdminPartners, AdminReviews,
PartnerDetails, AdminAddPartner
```

Navigation patterns:
- `useNavigation()` for imperative navigation
- `useRoute()` with `RouteProp` for typed params
- Route params passed as objects: `navigate('ProviderDetail', { provider })`

**Back vs. Up — use `useAppNavigation()` (`hooks/useAppNavigation.ts`):** the app is one flat stack, so bare `goBack()` follows push *history*, which can re-enter a completed flow. Distinguish the two intents:
- **Back (history)** — linear drill-downs (Home → Detail → Book) use `goBack()`. `AppHeader`'s default back already guards with `canGoBack()` and falls back to Home, so it never no-ops.
- **Saved (a form with its own URL)** — close it with `leaveTo(parentRoute)`: back when there is history, else `popTo` the parent list. A bare `goBack()` does nothing on a form opened from its URL (a reload, a link), so the saved form stayed on screen and invited a duplicate save. Used by Create Offer, Add Partner, Change Password; Add Pet does the same by hand.
- **Done / Up (hierarchy)** — terminal screens must NOT `navigate()` back to a tab (that leaves the finished flow in history). Use `resetToTab(tab)` / `resetToScreen(route, params, tab)` to wipe the stack so back can't re-enter. Auth completion uses `navigation.reset({ index: 0, routes: [{ name: 'Login' }] })` (or `resetToAuth()`). Already applied to BookingConfirmed, ApplicationSubmitted, VerifyEmail, ForgotPassword.

Implementation notes (`App.tsx`):
- The whole stack is gated on `isLoggedIn`; while `isLoading` (session restore) — and again while the deep link resolves — a full-screen `PetLoader` splash is shown.
- `MainTabs` registers all five tabs (`Home`, `Search`, `PartnerHub`, `AdminDashboard`, `Profile`) and renders the custom `components/shared/TabBar.tsx` as the navigator's **`tabBar`** (the built-in one is measured at zero via `tabBarStyle: { display: 'none' }`). It used to be mounted per screen — `footer={<TabBar />}` in each of the five — which stopped working when tab switches became a slide: a bar inside a scene slides away with it. Mounted on the navigator there is exactly one, it sits above the scenes, and it owns its own bottom safe-area inset (it no longer has a screen's `SafeAreaView` above it). It still positions itself `absolute bottom-0`, so it overlays content and costs the scenes no height.
- **`AppShell` wraps `Stack.Navigator`**, so the web design's sidebar and top bar mount once instead of per screen — a per-screen sidebar would slide in over the sidebar already on screen during every stack push. Being outside the navigator it has no `useNavigation`, so it navigates through the container ref (`navigation/navigateToNavItem.ts`); a **tab** route must be addressed as `navigate('MainTabs', { screen: 'Home' })`, because the tab names do not exist at the root and navigating to a missing route silently does nothing.
- **Stack transitions are instant on the web design** (`animation: isWebLayout ? 'none' : 'slide_from_right'`). Sliding a screen in from the right echoes a phone gesture that does not exist in a browser, where the sidebar stays put and the slide only makes every navigation feel slow.
- **Tab screens stay mounted** — React Navigation 7 dropped `unmountOnBlur`, so a tab keeps its state and does NOT remount when you come back to it (the option sat in `MainTabs` doing nothing until 2026-08-24). Fetch in `useFocusEffect`, not `useEffect`, whenever a screen needs fresh data on return; see `MyPetsScreen`.
- **Tab switches slide horizontally, in the direction the tab sits in the bar** (`navigation/tabTransition.ts` → `useTabSlideOptions()`, applied in `MainTabs`): Search → Home brings Home in from the left, Home → Search brings Search in from the right. Replaced the hard cut that stood from 2026-08-24 to 2026-09-14.
  - **The travel distance is the whole rule.** The named presets (`'fade'`, `'shift'`) cross-*fade* the scenes, and since the scenes are siblings neither can be drawn opaquely over the other — mid-switch both are partly transparent and each screen's card borders, shadows and section outlines ghost through the other. A full scene-width slide with no opacity change keeps the two scenes exactly adjacent, so they never overlap and nothing blends. Shorten the travel (`'shift'` moves 50px) and the ghosting is back.
  - **The travel is the window width, on both designs.** A scene is the whole window on a phone and the window minus the sidebar on the web, so this is exact on one and slightly generous on the other — deliberately, because the two errors are not equal: too short puts the scenes back on top of each other (the ghosting), while too long only delays the incoming screen, and `Easing.out` hides the sidebar's worth of overshoot in ~14ms of a 260ms slide. It used to subtract `SIDENAV_WIDTH.desktop`, which was exact until the sidebar became `fit-content` — it is sized by its labels now, so it varies by language, and subtracting a guess can subtract too little. Pinned by `__tests__/responsive/tabTransition.test.ts`, which asserts the travel is never shorter than the window.
  - No `animation` name is passed — naming one would supply that preset's interpolator as the default. `useReducedMotion` falls back to `animation: 'none'`.

---

## Community

Adoption (with a Responsible Adoption Agreement), health records and a forum, planned in the backend repo's [`docs/community/`](../PetBookerBackend/docs/community/README.md). Its README says which PRs are built, and `foundations.md` §6 is the app's design: routes, URLs, i18n, the hub.

**Everything ships dark behind `navigation/communityFeatures.ts`.**
- **Switches:** `COMMUNITY_LIVE` has one switch per area (`adoption`, `health`, `forum`), all `false` until that area's go-live PR (FE-C3, FE-C4, FE-C5).
- **What a switch hides:** while an area is off, its screens may exist and open by URL, but nothing links to them. With every area off, the Community tab and the sidebar group are absent.
- **How to read one:** through `isCommunityLive(area)` (no area = any). Tests mock the module rather than flip it.
- **The backend has its own switches:** `COMMUNITY_*_WRITES` decides what the API accepts (a closed area answers 422 `Community_Disabled`); this module decides what the app shows.

**Navigation** (`navigation/navItems.ts`):
- **Tab:** a `community` group and the `Community` tab (`community: 'hub'`, `optionalTab`), between Search and Partner.
- **Area items:** each carries `community: '<area>'` and is filtered by `isLive`.
- **Health records** is `guestSignIn`: a guest sees it, and a press remembers its path and opens Login (`pressNavItem(item, event, isGuest)`).
- **Child screens:** they select their area through `NAV_PARENTS`.

**Guests and actions** — `hooks/useCommunityAction.ts`, for the hub and every Community feature:
- **A guest** signs in first and comes back to `resumePath` (e.g. `community/adoption/new`), so the form they asked for opens, not just the page.
- **A managed business login** is told a personal account is needed (`community.personalAccountTitle`/`Body`).
- **Anyone else** goes ahead.
- **The plumbing:** `useRequireSignIn` takes the same optional `resumePath`, and `pendingDeepLink`'s `GUEST_PATH` already lists every public Community path.

**The hub** (`screens/community-screen`):
- **Cards:** one per live area, each a whole-card link (`CommunityAreaCard`), plus quick actions (`CommunityQuickActions`: List an animal, Start a topic, the agreement).
- **Data:** no fetch of its own; each area adds its counts to its card when it goes live.
- **With nothing live:** "not available yet".
- **For a business login:** no Health records card.

**Wording** (`__tests__/communityTerminology.test.ts`): Serbian says *udomljavanje*, Russian *пристройство*, never *usvajanje* / *усыновление* / *удочерение*; Serbian Community text is Latin script.

**i18n sections:** `community`, `adoption`, `agreement`, `health`, `forum` (each area fills its own).

### Adoption

**The adoption screens are designed in the backend repository at [`docs/community/adoption-frontend.md`](../PetBookerBackend/docs/community/adoption-frontend.md), against the API contract in `docs/community/adoption-backend.md` §6.** A mismatch with that contract is a bug in the app. Each adoption PR re-checks the rows of its §3.2 that it uses against the merged backend PR it needs.

- **Status:** FE-A1 built the services and plumbing; FE-A2 the public list and the listing page. The form (FE-A3), the admin queue (FE-A4), requests and My adoptions (FE-A5) follow, and the buttons that lead there (Add a listing, Request adoption, My adoptions) navigate to routes those PRs register. Nothing links into Adoption until FE-C3.
- **`AdoptionList`** (`/community/adoption`, both stacks, readable signed out): the public list, newest first (`Order=1`), paged as the reader scrolls. **Every filter is the server's** (`adoptionFilters.ts`: species OR-ed into one mask, sex, one age band shown only while no species or a dog or cat is chosen, size, city, "Available now only" = `Status=0`). Phone: a "Filters (n)" sheet holding a draft; web: a rail applying on change, the city debounced (B20). Cards (`AdoptionListingCard`) are whole links. Adding a listing goes through `useCommunityAction` (a guest signs in and resumes `community/adoption/new`; a business login is told why).
- **`AdoptionListingDetail`** (`/community/adoption/:listingId`, the listing as a head start kept out of the URL): photos (`ListingGallery`: plain while `listingIsPublic`, `PrivateImage` for the lister and admins otherwise, a placeholder for anyone else), facts, temperament and health in words (Yes / No / Not tested / Unknown), where it is, the giver's conditions, who listed it (`components/community/MemberLine`: a display name, never a username; a closed account reads "Deleted member"), the two standing notices and the agreement card. The call to action is `requestCtaOf` (`RequestCtaPanel`; a sticky footer on the phone, the aside on the web). A 404 reads "This listing isn't available any more". Share shows only for a public listing in a build that can share.
- **`services/adoption-listings.ts`** — the enums (`AdoptionListingStatus`, `AdoptionAgeBand`, `AdoptionSize`, `AdoptionSituation`, `AdoptionListingView`, `AdoptionModerationFlag`), the mirrored limits (`ADOPTION_*`: pre-checks only, the server decides; HARDCODED_VALUES.md), the read types (`AdoptionListingDto`, `AdoptionPerson`: a display name and avatar, never a username or contact; null = a closed account), `getAdoptionListingsPage` (PascalCase `View`, `Species`, `Sex`, one `AgeBands`, one `Sizes`, `City`, `Status`, `IsOpen`, `ApprovalStatus`, `Flagged`, `Order`; **a missing `Order` is oldest first**, so the public list and My listings pass `SubmissionOrder.NewestFirst`), `countAdoptionListings`, `getAdoptionListing`, `getAdoptionSummary` (every count and the caller's caps), `createAdoptionListing`/`updateAdoptionListing` (photos as `ListingPhotoInput`: `local` ones uploaded at submit through `uploadFilesInBatches`, `kept` ones keep their row, `reused` files of a pet or an earlier listing go as new rows; exactly one cover; an update with `photosChanged: false` sends `photos: []`, so a typo fix never re-uploads or goes back to review), `withdrawAdoptionListing`, `confirmAdoptionListing` (BE-7), `deleteAdoptionListing`. Never sent: the owner, `ageBand`, approval, moderation, statuses or anything the server sets.
- **`services/adoption-requests.ts`** — `AdoptionRequestStatus`, `AdoptionRequestView` (Sent, Received, All), the housing and yard enums, `OPEN_REQUEST_STATUSES`, the request read type (a questionnaire field is null when withheld; contacts cross only once accepted), `getAdoptionRequestsPage` (newest first), `getAdoptionRequest`, `createAdoptionRequest` (no `agreementVersion`: the server sets it), and the actions `accept` (`{ contactReply }`), `decline`/`release` (`{ reason }`, trimmed or null), `withdraw`, `complete` ("Mark as adopted").
- **Cache:** writes invalidate by path (`adoption-listings`, `adoption-requests`), and the two fan out to each other (`RESOURCE_FANOUT`): every request action moves its listing, and withdrawing or taking down a listing closes its requests.
- **`screens/adoption-screen/adoptionFormat.ts`** — the display rules, pure, the wording ones taking `useLocale()` first: `ageLabel` ("under a month", "5 months", "about 2 years"), `listingFacts` (the age band for dogs and cats only), `listingBadges`, `requestBadge`, `contactLink` (`tel:`/`mailto:`), `containsContactDetails` (the soft check before a request: e-mail, 8+ digits, a link, a messenger, an @handle; a year passes), **`requestCtaOf(dto, viewer)`**, the listing page's call to action (the design's §4.3 table, first match wins: guest, business login, lister, own open request, declined before, reserved, adopted, not taking requests, under 18, at the cap, else Request), `readyDate`, `confirmDue`/`isStale` (BE-7) and **`listingIsPublic`** (Approved, not taken down, not Withdrawn, not stale: whether its photos load for anyone, or only through `PrivateImage` for the lister and admins).
- **`services/share.ts`** — `canShare()` / `shareLink(title, path)` (`'shared'`, `'copied'`, `'dismissed'`): the system share sheet on a phone (the link in `url` on iOS, in the message on Android), `navigator.share` on the web, else the link copied. A phone needs `EXPO_PUBLIC_WEB_BASE_URL` (the web app's public origin) and without it Share hides itself; the web uses its own origin.
- **The Responsible Adoption Agreement** (FE-AG1; backend `docs/community/adoption-agreement.md` §6): a free template PetBooker recommends for every adoption. **`AdoptionAgreement`** (`/community/adoption/agreement`, `?lang=sr|en|ru` kept in the address; both stacks, readable signed out; Back goes up to the Community hub) explains it in seven sections of bundled text (`agreement.*`) and offers the downloads. `services/adoption-agreement.ts` reads `GET /api/adoption-agreement/info` (public; `useAdoptionAgreementInfo`, cached an hour, one entry for every reader) and builds the download address (`?lang=&format=pdf|docx`). **No download button until `/info` says `published: true`**: until a lawyer-approved version ships (BE-AG3) the API publishes nothing (`published: false`, `version` null) and a download answers a JSON 404, so the page and the cards say "available soon", and a failed `/info` shows a retry. Shared pieces in `components/shared/`: `AdoptionAgreementContent` (the text, framed by the page or the pop-up), `AdoptionAgreementDownloads` (language chips, PDF and DOCX links with their size, the version line; `compact` is the buttons alone and says nothing when unpublished), `AdoptionAgreementModal` (the text over a form), `AdoptionAgreementCard` (`list`, `listing`, `handover`, `completed`: FE-A2 and FE-A5 place them) and `AdoptionAgreementConsent` (the request form's "willing to sign" box, **rendered only while published**; FE-A5 binds it to `acceptsAgreement`). Downloads are links on the web (B21).
- **Labels:** the adoption enum tables live in the i18n files (`enums.adoption*`), not in `/enums`; they are authoritative and the backend copies them. `enums.sex` gained `3` (Unknown), which listings use.

### Health records

Private per-pet vet history (backend `docs/community/health-records.md`). Owner decision D25 (2026-12-02): one reminder a week before a due date (no overdue nudge), deleting a record erases it at once, no Pet ID card yet, no "due within" filter or "oldest" sort.

- **`services/pet-health-records.ts`** — `getPetHealthOverview` (every pet with counts, last record and next due item; behind the home, a pet's header and the hub), `getPetHealthRecordsPage` (`PetId`, `Type`, `OpenDue`, `Sort` = `Newest` | `DueSoonest`), `getPetHealthRecord`, `fieldsFor` (which fields a kind takes, read from `/enums` `petHealthRecordType[].requiredFields/allowedFields`; null while missing), `daysUntil`. Writes: `createPetHealthRecord` (a follow-up is a create naming `followUpOfRecordId`), `updatePetHealthRecord` (a PUT of the whole record: the API maps every field, so "remove the due date" sends the record back with `nextDueOn: null`), `deletePetHealthRecord`. `toRecordBody` trims, sends a blank as null and **sends a field the kind doesn't take as null** (the API refuses such a detail rather than dropping it, so changing the kind must not carry the old kind's details along). A Weight write also invalidates `pets` (the server sets the pet's weight); a delete doesn't (deleting a weighing changes nothing). Every path is the cache resource `pet-health-records`, and a pet write fans out to it.
- **The due state is the API's `dueState`** (`PetHealthDueState`: None, Upcoming, DueSoon, Overdue, Done), shown by `components/health/DueBadge` in words and an icon. The app never works it out; the overview's `today` only words "in {n} days" (`components/health/dueWhen`).
- **Screens:** `HealthRecords` (`/community/health`, a card per pet), `PetHealth` (`/pets/:petId/health`, all records by month or the open due items, a type filter), `PetHealthRecordDetail` (`/pets/:petId/health/:recordId`: Edit, Delete, and on an open due item "Log the next one" and "Remove the due date"), `AddPetHealthRecord` (`/pets/:petId/health/new`, optional `type` and `followUpOf`) and `EditPetHealthRecord` (`/pets/:petId/health/:recordId/edit`; the record rides along as a head start, kept out of the URL). All signed in only (not in `GUEST_PATH`), and a business login sees "need a personal account". `useHealthOverview` reads the overview through the cache; `useHealthSummary` turns it into the hub card's line.
- **The reminder** (FE-H4): `HealthRecordDueSoon` (63) arrives a week before a due date, once per date, never for a date written inside the week (BE-H4; D25 cut the overdue notice, so there is no type 70). It names the pet and the date only. It opens the record (`notificationRoute`), refreshes `pet-health-records` when it arrives live (`notification-invalidation`), and shows `medkit-outline` in the feed. The form's hints ("We'll remind you a week before.") promise exactly this.
- **Entry points** show only while `isCommunityLive('health')`: the hub card and sidebar item, and a "Health records" footer on each My Pets card (the delete confirm then also says the records go with the pet).
- **The record form** (`screens/pet-health-record-form-screen/`, one component for both routes): the kind first (`RecordTypePicker`, a tile grid that folds to "Type: X · Change"), then only the fields `fieldsFor` allows, with the required ones starred. `validateHealthRecord` mirrors the API's checks (date from 1990 to tomorrow, next due after the date and at most 5 years on, valid-until after it, an end not before it, a weight over 0 and at most 200 kg) so mistakes are named under their field; the API stays the judge and its refusal is shown as sent. Dates are `DateField`s on "YYYY-MM-DD" strings (`healthDates.addToDateOnly` clamps to the month's end); Next due has quick picks (1, 3, 6 months, 1 year from the record's date) and a hint that is told by the overview's `today` and `dueSoonDays` whether an early reminder will come. Valid until fills an empty Next due on a vaccination. `FollowUpPicker` ("Completes") offers the pet's open due items of the same kind, and changing the kind drops the choice. No attachments: they come with FE-H3.
- **Add record** sits in the health home's header (one pet: straight to its form; several: "Which pet?") and under each pet's card, in a pet timeline's header (started as the kind the list is filtered by) and on its empty list.
- **Labels:** `recordSubject` (title, else product, else weight, else the kind) and `recordFacts` (the filled-in fields, labelled per kind). Kinds are `enums.petHealthRecordType` in the i18n files.

---

## Screens Reference

| Screen | Container | Purpose |
|---|---|---|
| HomeScreen | `screens/home-screen/containers/HomeScreen.tsx` | **API-wired** — each row is its own backend endpoint (`services/home.ts`): Near You → `getNearMe({lat,lng})`, Most Popular → `getMostPopular()`, Recently Booked → `getRecentlyBooked()`, Special Deals → `getOnSale()`, all fetched in parallel in `useFocusEffect` (each wrapped so one failing row doesn't blank the page; re-runs when location resolves). Each returns the full service read shape, so a card renders from the rail alone — `price` (post-discount), `appliedDiscountType`/`Amount` (the "-25% OFF" badge), `rating`, `imageUrl`, `currency` — with no second request. **Every rail is always drawn, cards or no cards** — a row that deleted itself when it was empty took its heading with it, so the page reflowed between loads and a reader could not tell a row with nothing in it from one this build does not have (on a wide window it silently collapsed from four sections to one). A row with no cards shows a compact strip in their place (`emptyRow`), and **which strip depends on why it is empty** (`emptyFor`): a failed request gets "couldn’t load" + a Retry labelled with its row — which reloads the whole page, since the four rails answer from one host — while a row that simply came back empty gets its own line ("nothing near you yet", "no deals right now", …) and no Retry, because an empty catalogue is not something Retry can fix. Per-row failure is tracked separately (`failed` + `nearYouFailed`) for exactly that reason. **Card tap → ServiceDetail for that specific service** (service-centric — no provider step; the booker reads the full service before BookService); pills match `serviceProviderType` enum labels. There is no greeting/tagline card. | **Category quick filters** are compact outlined chips under a "Browse by service" label that wrap on both designs (all six visible at 390px; they were big filled buttons in a sideways scroller). **"Add your pet" card** (feedback 2026-10-18): a customer (not partner/admin/managed profile) with no pets sees a welcome card under the chips → AddPet (`goBackOnSave`); it goes when they add a pet (the `pets` resource) or press "Not now", stored per account on the device (`services/pet-prompt-storage.ts`).
| SearchScreen | `screens/search-screen/` | **API-wired (service-centric)** — `getServices({ isActive: true })`; server-side filters (see `GetServicesParams`); list/map toggle (the **active view is the filled button** on a light surface — web, and the dark-mode phone header — and the **white pill on the light-mode phone header**, which is itself brand green; announced via `Button`'s `selected` → `aria-pressed`. On the web it was inverted until 2026-10). **Search text is the `query` route param** — set by the web `TopBar` (shown on the page as a removable chip, and as the title) or by the field above the list on a phone (which has no top bar) — and sent as the API's `Query` (service name, provider name, or type label); a Home-endpoint category filters its complete list by it client-side. Until 2026-10 the top bar sent `query` and nothing read it. **Card tap → ServiceDetail for that service** (no provider step). ListView/MapView take `services: ServiceSearchItem[]`. **Services at the same spot share one pin** (`components/pinGroups.ts`: grouped to ~1 m, labelled "3 · 900 RSD+", or in selection mode "✓ 2/3") that opens a list of them — each row opens its service or, in selection mode, ticks it; without it they stacked and only the top one could be clicked, which is the ordinary case for a provider's services pinned at its address. **Map pins come from the server's `mapLocation`** (the service's own address point, else its provider's — most services have no address of their own, and pinning by `address.location` alone left them off the map), then `address.location`; addresses without coords are forward-geocoded lazily when map view opens (sequential, cached by id, fail-soft — see the geocode effect); services with no resolvable location get **no pin** (lat/lng are `number \| null`, no more 0,0 markers). Both maps hide POI labels + transit (`MAP_DECLUTTER_STYLE`); the web map uses classic `maps.Marker` with SVG icons and **no mapId** — inline `styles` are ignored with one (the other web maps keep AdvancedMarkerElement + DEV_MAP_ID). |
| PartnerHubScreen | `screens/partner-hub-screen/containers/` | **API-wired** — partner dashboard (partner-only). **While nothing the partner offers can be booked it opens on a setup card**: "Add your first service" (straight to the editor) with no services, "No service can be booked yet" (to My Services) when the ones there are paused or have no hours — read from the service list the promotions badge already loads (`loadServiceSummary`; bookable services rank first, so page one answers it). Pills/badges come from `getProviderOverviewStats` (earnings, clients, upcoming appointments, rating — shown only when `totalReviews > 0`, pending requests, `inProgressAppointments > 0` → live-session banner); the ±% badge from `getProviderEarnings(id, 2)` + `monthOverMonthChangePct`; the activity feed from `getProviderRecentActivity(id, 4)`. Two things the stats API doesn't cover stay local: the "today" count (a **day-scoped** `getBookings` range query, not a full-list fetch) and active promos (`loadServiceSummary`, which also answers the setup card). |
| AdminDashboardScreen | `screens/admin-dashboard-screen/containers/` | **API-wired** — admin panel (admin-only). Tiles from `getAdminOverviewStats()` (all-time revenue, revenue this month, services scheduled, new partners this month, active partners) and the bar chart from `getAdminRevenueByServiceType()`. **The month/year toggle and ±% badges were removed** — the server exposes no period buckets or prior-period baselines, so the screen shows the figures the API actually reports rather than deltas derived from a truncated page. Quick-action badges use the exact ApprovalStatus queues, **not** `/admin/banner` (see `services/stats.ts`). |
| ProfileScreen | `screens/profile-screen/containers/` | **API-wired** — header shows the real avatar (`getUser(currentUser.id).avatarUrl` → `resolveImageUrl`, initials fallback on error/none) + first/last name + email, loaded on focus; + settings menu |
| ProviderDetailScreen | `screens/provider-detail-screen/containers/` | **API-wired — the provider page** (route `ProviderDetail`, URL `/providers/:providerId`). Opened from the provider card on ServiceDetail or by URL; takes `{ providerId, provider? }` and fetches the record (the view model is only a head start). Shows the public profile (`about`, years of experience), approved reviews and the provider's active services, marking `isBookable === false` ones Unavailable. |
| ServiceDetailScreen | `screens/service-detail-screen/containers/ServiceDetailScreen.tsx` | **API-wired — the pre-booking read-everything step**. On the web design the details sit in a card beside a sticky `TwoColumn` panel with the price, Book Now and a labelled Message provider (Book Now used to be ~1,750px down). **The web body has no ScrollView of its own** (feedback 2026-10-21): even flattened by `document-scroll.web.ts`, a ScrollView keeps `overflow-x: hidden`, which makes it the sticky panel's scroll container — one that never scrolls — so the panel scrolled away with the details; the phone keeps the StickyFooter (route `ServiceDetail`, param `{ service: ServiceDto }`). Home/Search cards now land here first (not straight on BookService). On mount fetches the full service (`getService(id)`) for its `reviews[]` (approved only server-side since 2026-10-13; the client-side `approvalStatus === Approved` filter stays as belt-and-braces), then **`getServiceProvider(service.serviceProviderId)`**, because a service read carries no provider record at all. Both fail-soft: the route-param service still renders, just without reviews / the provider card. Renders hero image, name/type, rating + effective/struck price, About, provider (name/avatar/address/verified), additional services (`getEnabledServiceAddons`), accepted pets (`details.acceptedSpecies` FLAGS), "Good to Know" facts (duration/weight/live-tracking/lead-time), working hours (`schedulesToWorkingHours`), and the approved reviews. A sticky **Book Now** CTA is the only path forward → `navigate('BookService', { service })` with the full DTO. |
| BookServiceScreen | `screens/book-service-screen/containers/` | **API-wired** — URL `/services/:serviceId/book` (a reload resumes the form: the screen fetches the service by id when no `service` head start was passed). Books **one specific service** (`{ serviceId, service }` from ServiceDetail's Book Now). While Continue is disabled it says which step is missing, and the total reads "from" until picked extras are priced by the quote; `serviceProviderId` is read off the service. There is **no "Choose Service" step** — Step 1 shows the fixed service. Add-ons are whatever the provider offers (`getEnabledServiceAddons` over `service.additionalServices` — an open list, not a fixed three); which address pickers appear is derived from the selection's `distanceLeg`s via `requiredAddressesFor()`, and a per-distance extra **requires its location on a map** (`MapAddressPicker`) before continuing — the dropped pin is reverse-geocoded into an `AddressDto` via `services/geocoding.ts` and carried on the appointment as `pickupAddress`/`leaveOverAddress`. **Every amount on the screen comes from `getBookingQuote()`**, re-run (debounced on a serialized `quoteRequest`) whenever something price-relevant changes; while it's in flight or **failed, continuing is blocked** — the screen never shows a stale or guessed price. The appointment handed to ReviewBooking carries the server's own bill lines (`addons: BookingAdditionalServiceReadDto[]`) plus the ids to re-send (`addonIds`) and the measured `pickupDistanceKm`/`leaveOverDistanceKm` for display. Real pets + shared DatePicker for the date (unscheduled weekdays grayed out via `isDateEnabled`). Time is picked via `TimeSlotPicker` (hourly 1h slots **derived from `service.schedules`** per weekday — a day with no schedule shows no slots; availability also factors the provider's real bookings for that day; see `services/bookings.ts` notes). Passes `{ service, appointments }` to ReviewBooking. | **Feedback 2026-10-18:** starts every 30 minutes (`SLOT_STEP_MINUTES`) whatever the slot length, grouped Morning / Afternoon / Evening; a start may span two availability segments (`slotMath.roomIn`, unit-tested); **several pets** can be picked (one booking each, one quote — the price doesn't depend on the pet) and **"Repeat on other days"** offers the same time on the next 14 days, so one Add makes days × pets appointments (bulk, still one all-or-nothing batch); **Add keeps pet, extras and addresses** (only the time clears — it used to wipe both map-picked addresses); a lone bookable pet is preselected; a "Good to know" box states duration, confirmation, payment, deposit/cancellation and lead time; route param `date` opens the calendar on the searched day. **Overnight hours**: the slot maths reads the picked day's segments followed by the next day's (`slotMath.daySegments`), so a 23:30 start can run past midnight into an overnight window; starts are grouped After midnight / Morning / Afternoon / Evening / Night (from 22:00). **Since 2026-10-21:** a service priced per hour/day/night (`serviceUnit`, options excluded) asks **How long** — 1–8 h, or 1–14 days/nights as 24-hour stays judged across days like the server (`slotMath.stayRoom`/`stayStartCandidates`), priced `unit price × unitsFor(...)` until the quote lands; **Repeat on other days** has *Pick days* and *Every week* (weekdays × 2/4/8 weeks, full days skipped and counted); one checkout holds at most `MAX_BATCH_APPOINTMENTS` (60). **Web design (feedback 2026-10-21, `directCheckout`):** no Add appointment step, no list of added appointments and no cart — **Continue sends what is selected** (every picked pet on every repeat day) straight to Review as one booking. The service opens the page as a presentation card (whole photo, type, name, rating, price) instead of a "selected" step, and the steps are grouped on white cards: 1 date & time (duration/length first), 2 pet, 3 extras (optional), notes, then the total with Good to know. The phone keeps its numbered sheet, Add appointment and the cart. |
| ReviewBookingScreen | `screens/review-booking-screen/` | **API-wired** — takes `{ service, appointments }`; shows the **service** (name/type/image), not a provider. The `PriceBreakdown` lists Service, discount, and each add-on; **per-distance add-ons render an itemized sub-breakdown** — Start fee / Distance ({km} × {rate}) — from the server's own line (`baseFee`/`perKmFee`/`distanceKm` on `appointment.addons[]`, quoted in BookService), aggregated by name across appointments (base fee shows `×count`). The per-km portion is derived as `price − baseFee` so the sub-lines always reconcile to what is actually charged rather than re-deriving the surcharge formula. Confirm resolves a payment method (auto-creates a default if none) and POSTs a real booking via `createBooking()` (`serviceProviderId` from the service). Payment selector is still UI-only (online/cash → Card/Cash). | Ends with **"What happens next"** (provider confirms → pay from the booking or in cash → message / live tracking).
| BookingConfirmedScreen | `screens/booking-confirmed-screen/containers/` | Post-booking confirmation — takes `{ serviceName }` |
| MyPetsScreen | `screens/my-pets-screen/containers/` | User's pets list |
| AddPetScreen | `screens/add-pet-screen/containers/` | Create/edit pet + bulk photo upload. Tap a photo to pick the **profile photo** (`isSelected` + `photoUrl`); defaults to the first. **Two routes, one screen:** `AddPet` (`/pets/new`) and `EditPet` (`/pets/{id}/edit`, params `{ petId, pet? }`). My Pets hands the pet's values over in memory (`toPetFormValues`, `screens/add-pet-screen/petForm.ts`) so the form opens at once; from the address alone (a reload, a bookmark) it loads the pet by id first, and a pet that can't be loaded shows the error with a way back to My Pets. Editing used to be `AddPet` with the whole pet as a param, which the web wrote as `/pets/new?pet=[object Object]` and a reload handed back as that string (2026-11-12). |
| SettingsScreen | `screens/settings-screen/` | App settings |
| BecomePartnerScreen | `screens/become-partner-screen/containers/` | Partner signup pitch. The stats card above "Why Partner with Us" is **API-wired** — `getPlatformStats()` on mount replaces what were three hardcoded marketing figures (`10K+` / `2K` / `4.8★`). Each tile is dropped when its backing count is 0 (`totalReviews`, `earningPartners`), and a failed fetch hides the card rather than showing numbers the platform can't back — deliberately fail-soft, since the pitch below it is the primary content. |
| PartnerApplicationScreen | `screens/partner-application-screen/containers/` | Multi-step partner application form. **Step 2's service picker is the `serviceProviderType` enum** (`useEnums()`, labelled via `tEnum`, static `PROVIDER_TYPE_LABELS` as the pre-load fallback) and is a **multi-select of every kind of service offered** (`components/shared/ServiceTypePicker`, app review G13; at least one, never preselected) — each service the partner adds later picks one of these. It was a local list of six invented ids (`dog-walking`, `training`, `veterinary`) that matched no enum member, and `createServiceProvider` never read it: every application was filed as `type: 0` (Sitter). The kinds go on the payload as `serviceTypes` → `offeredTypes` (the first is the main `type`); the business profile edits them with the same picker, and the service editor offers only these (never preselected), with a guide and Mon–Fri 09:00–17:00 hours on a partner's first service. AdminAddPartnerScreen reuses the same steps, so it shares the form shape. **Every step is checked before the next opens** (`applicationValidation.ts`, pure and unit-tested): name, email, phone and — without an account address — the address; type, experience, about, motivation; a profile photo and the ID's front. Missing fields get a red outline and the reason under them (the steps take an `errors` prop), and Submit re-checks all three and returns to the first incomplete one. Until 2026-10-15 nine fields were marked required and none was checked: an empty application reached step 3 and failed on "'Name' must not be empty.", and with a name it went to the admin with no ID. |
| ApplicationSubmittedScreen | `screens/application-submitted-screen/containers/` | Post-application confirmation |
| PartnerWelcomeScreen | `screens/partner-welcome-screen/containers/` | The "You're Approved!" celebration + five-slide partner tour. **Opened by the unread `ServiceProviderApproved` notification** — at sign-in (`App.tsx` asks for one, marks it read, and navigates) or by tapping it in the inbox (`navigation/notificationRoute.ts`). It is deliberately NOT a per-device "seen" flag any more: that is a fact about the browser, so a partner approved months ago met the tour again on every fresh browser or reinstall, between them and the app they had signed in to use. On the web design `AppShell` unmounts the sidebar and top bar for this route (`FULL_BLEED_ROUTES`), so the celebration owns the whole window instead of sitting in the content column. Terminal: Skip resets onto the PartnerHub tab; the last step's CTA does too, except for a partner with **no services yet**, for whom it reads "Add your first service" and opens the service editor with Partner Hub behind it (G13). |
| AccountScreen | `screens/account-screen/containers/` | **API-wired** — loads `getUser(currentUser.id)`; edits first/last name, phone, avatar, address. Save: upload new photo via `uploadFile` → `avatarUrl`; picked address sent **inline** in the user body (`address` with `id:0` — backend creates + links it, verified); then `updateUser({ ...original, ...edits })` (**PUT** — no PATCH; full record round-tripped so passwordHash/salt survive) + `refreshUser()`. Address uses `MapAddressPicker` (opens on current location). Email read-only; payment card is mock |
| ChangePasswordScreen | `screens/change-password-screen/containers/` | **API-wired** — `changePassword()` (current/new/confirm); reached from Settings |
| ForgotPasswordScreen | `screens/forgot-password-screen/containers/` | **API-wired** — 2-step: `forgotPassword(email)` → `resetPassword(token,…)`; reached from Login |
| MyBookingsScreen | `screens/my-bookings-screen/containers/` | **API-wired** — `getBookings({ userId })` in `useFocusEffect`; Upcoming/Past tabs from `bookingState`. Each card's **View Details → BookingDetails** (`{ bookingId }`). Completed cards with no review yet show a **Leave a Review** action → `ReviewModal` (`useReviewModal`); on submit, the list reloads so the new rating replaces the CTA. |
| BookingDetailsScreen | `screens/booking-details-screen/containers/` | **API-wired** — `getBooking(bookingId)`; on the web design the booking (header, appointment, location, review) is a card beside a sticky card with the bill, the payment panel and Cancel; time shows the booked window and the pet's photo sits in its row; read-only recap (service/provider, status, date/time, pet, pickup/drop-off addresses, payment method + price breakdown). For completed bookings: shows the existing review's stars, or a **Leave a Review** CTA → `ReviewModal` (re-fetches the booking on submit). **The partner opens it too** (accepting a group request lands here): everything customer-only — Cancel, Pay, Leave a Review — is gated on `isCustomer`, and the partner sees a **Customer** row instead of Provider. |
| MyScheduleScreen | `screens/my-schedule-screen/containers/` | **API-wired** — Day/Week/Month share `components/ScheduleParts.tsx` (a card panel, a light green header strip with chevrons, "Today"/back-to-today and the legend, appointment rows); the web month uses fixed 84 px cells with "N booked · Xh", the phone month compact tiles; loads bookings (partner: by provider, user: by userId) into the schedule source on focus; partner mode excludes pending requests (`currentStatus = ServiceRequestedByUser`) — they enter the schedule only after Accept in NewRequests; day/week/month views unchanged. A card names the other side (`counterpart`): the customer on a partner's schedule, the provider on a user's |
| MyServicesScreen | `screens/my-services-screen/containers/` | Partner's listed services. Add/Edit Service (`AddEditServiceScreen`) lets the partner tap a service image to pick the **profile photo** (`isSelected`, round-trips in edit). The **"Working Hours"** and duration-tier sections persist **nested on the service write** (edit prefills from `service.schedules[]` / `service.pricingOptions[]`); the only follow-up call left is `clearServiceSchedules` when every day is switched off. The **"Service Location"** section sets `service.address`: `MapAddressPicker` pin or a one-tap "Use my profile address" shortcut (copies `getUser(id).address` fields, **never the id** — no row sharing); saved via `resolveServiceAddressForSave` (see services.ts address notes). The **"Additional Services"** section is an **open list** the provider adds rows to (no fixed Pickup/Drop-off/Special-Needs trio): each row picks how it bills (`CHARGE_TYPE_OPTIONS`) and, when per-distance, which journey (`DISTANCE_LEG_OPTIONS`) plus baseFee/perKmFee/free/max km. The provider **doesn't name an extra** — `entryToAdditionalServices` derives it (a per-distance one from its leg, a flat one from the service name) and returns an ARRAY, because a **round-trip row expands into a Pickup and a Drop-off** sharing fees (the API prices each leg against its own measured distance). Row `id`s are preserved so an edit updates in place instead of churning the row and orphaning the bill lines of bookings that reference it; only the first leg of a split can inherit the id. Saved nested on the service write (`uiToServiceDto` → the desired full set) | **Late and overnight hours** (feedback 2026-10-18): an end time before the start runs into the next day (shown "next day", `isOvernightHours` in `serviceModel.ts`), and two one-tap presets — *Until 02:00* and *Overnight 20:00 → 08:00* — apply to the days switched on (all when none is).
| ServicePreviewScreen | `screens/service-preview-screen/` | Preview service before publish |
| ConversationsScreen | `screens/messages-screen/containers/ConversationsScreen.tsx` | **API-wired — the message inbox** (route `Messages`). The load is `useConversationsInbox()`: `getConversations` on focus, the live `ChatInboxUpdated` row spliced to the front rather than a refetch, and pull-to-refresh. **Phone** — the list, and tapping a row pushes `Chat` over it. **Web** — `MessagesSplitView`: the list is the left column of a two-pane messenger with a thread open beside it, the most recent preselected, and clicking a row swaps the thread in place (no navigation, so the list the user is choosing from stays on screen). |
| ChatScreen | `screens/messages-screen/containers/ChatScreen.tsx` | **API-wired — one conversation** (route `Chat`, params `ChatThreadTarget`: a `conversationId`, a `serviceProviderId`, or a `bookingId` — the last two get-or-create). The screen only picks the frame: the bare thread on a phone, the same `MessagesSplitView` on web with this thread open in it, so a thread reached from a notification or a shared URL looks like one reached by clicking. Selecting another thread there rewrites the URL with `setParams` rather than pushing, so browser Back still leaves Messages. |
| ChatThread (component) | `screens/messages-screen/components/ChatThread.tsx` | The thread itself — header, keyset-paged history, live hub subscription, typing, read ticks, composer (locked per `conversation.access`). `embedded` is the split view's frame: no back arrow, fills the pane instead of pinning to the viewport. The messages sit on a brand-green → white diagonal gradient (`THREAD_GROUND`, `expo-linear-gradient`; green top-left under the other side's white bubbles, white bottom-right under your green ones), on the phone design too; it replaced the pet pattern, which competed with the bubbles. |
| NotificationsScreen | `screens/notifications-screen/containers/NotificationsScreen.tsx` | **API-wired — the in-app notification INBOX** (route `Notifications`). `getAppNotifications({ userId })` on focus **plus live `NotificationReceived` pushes prepended via `useNotifications().subscribe`** (no refetch); marking read re-seeds the live bell badge (`refreshUnreadCount`). Rows show a per-`type` icon (`NotificationItem`), title/message, relative time, and an unread dot + brand tint. Tap → marks read (optimistic, `markNotificationRead`) and deep-links to BookingDetails when `dataJson` carries a `bookingId`; **`LiveTrackingStarted` (type 9) navigates to LiveSession (user mode)** instead. **`ServiceCompleted` (type 2) notifications open a `ReviewModal` instead** (via `useReviewModal`): tapping one — or, if left unread, the newest such notification **auto-pops** on the next load — resolves its booking (`getBooking`) and prompts for a 1–5 star + comment review. Opening it (clicked or auto) marks it read; if the booking is already reviewed (`booking.review` set) the modal is suppressed (falls back to BookingDetails), so a reviewed prompt never reopens. "Mark all read" header action (`markAllNotificationsRead`: one `POST /api/app-notifications/read-all` over the whole feed, not a PUT per loaded row, which left everything past the first page unread); pull-to-refresh; empty/error states. Reached from the Home bell, the AppHeader bell (default `onNotificationPress`), and the Profile "Notifications" menu item. The Home bell shows an unread badge from `getUnreadNotificationCount` (refreshed on focus). |
| NotificationSettingsScreen | `screens/notifications-screen/containers/NotificationSettingsScreen.tsx` | **API-wired — notification PREFERENCES** (route `NotificationSettings`, header "Notification Settings"). Formerly the `Notifications` screen; renamed/moved here. `getNotificationSettings` on focus; each toggle persists via `saveNotificationSettings` (POST/PUT). **The push row is wired to the DEVICE** (`usePushPermission`): it reads as ON only when the account preference *and* the OS permission agree, turning it on raises the real OS prompt and records nothing if refused, turning it off also retires this handset's token, and a blocked permission shows `PushPermissionNotice` with an Open Settings button that deep-links to the OS (`Linking.openSettings`). Web and simulators render the row disabled with an "isn't available" notice instead of a switch that could never work. **Quiet hours are editable** — Start/End rows open the shared `TimePicker` and persist `dndStartTime`/`dndEndTime` (the backend suppresses push inside that window via `NotificationQuietHours`); this replaced a "Customize Schedule" button that had no `onPress` at all. The old id/userId-as-0 write bug is fixed backend-side (BACKEND_GAPS N1 resolved 2026-07-16): POST returns real ids (id = userId = the row's PK) and the create→update flow works. Reached from the Profile "Notifications settings" menu item. |
| NewRequestsScreen | `screens/new-requests-screen/containers/` | **API-wired** — a new request offers **Adjust price** (dialog → `adjustBookingPrice`, the service price in the partner's display currency; the server recomputes the total and tells the customer); tab counts refresh on focus and on any bookings invalidation (not per scrolled page); partner's bookings via `getBookings({ serviceProviderId })`; New/Accepted/Declined from state+currentStatus; accept → `confirmBooking` (POST /bookings/{id}/confirm), decline → a reason-input modal → `declineBooking(id, reason)` (POST /bookings/{id}/decline; reason stored as `cancelReason`, blank falls back to a generic reason); client name/email/avatar from the booking's populated `user` include; each card lists the booker's selected add-ons by name + charged price, read straight off the booking's `additionalServices[]` bill lines (no re-deriving from flags, no recomputing — the server froze both when it priced the booking) |
| LiveSessionScreen | `screens/live-session-screen/containers/` | **API-wired** — real-time run of the current booking, route param `{ mode: 'partner' \| 'user' }`. Selects the active booking on focus (partner: `getBookings({ serviceProviderId })` → in-progress `ServiceStarted` first, else soonest confirmed; user: in-progress booking they booked, else the soonest confirmed upcoming one — so they can watch the provider head out). Shows service/pet/counterparty + scheduled window + included add-ons. **Partner:** Start → `startBookingService` (currentStatus→3), then a `CountdownTimer` to `bookingTo` + a pickup/drop-off completion checklist (`AddOnChecklist`, local-only gate) + End → `endBookingService` (currentStatus→4, re-fetch-verifies past the B4 email-500); on tracked services (`details.supportsLiveTracking`) `useLocationSharing` streams device GPS to the location hub while started ("Sharing live location" chip). Once started, an **inline `LiveDirectionsMap`** renders under Additional services: it draws the **driving road to the selected pickup/drop-off** (`services/route-path.ts` → OSRM demo server returning polyline + km + ETA, straight-line fallback with `mins: null`; re-routed when the destination changes or the partner moves >80 m), with a "{km} · ~{mins}" summary in the section header. The route **origin** falls back in order: live GPS (`useLocationSharing().latest`) → one-shot `getCurrentPosition()` → **the service's own address** (`addressToPoint(service.address)`). That address tail matters: `getCurrentPosition()` returns null on a denied permission, so without it a blocked location permission left the map spinning forever. When every source fails the map shows a "Can't access your location" + Retry chip, never an endless spinner. The first addressed add-on auto-selects on start (one-shot per booking via a ref); tapping a row's **"Show on map"** re-points the pin + route to that add-on (address `location` coords when stored, else `forwardGeocode`). An "Open in Maps app" button hands off for turn-by-turn. **User:** the booker sees the mirror image of that screen, built from the **same `LiveDirectionsMap`** (the old booker-only `LiveTrackingMap` was folded into it — it takes an optional `trail`/`originLabel`/`waitingLabel` and, with `destination: null`, simply follows the moving marker). `useLiveLocationWatcher` feeds the map: origin = the provider's streamed position (marker + faded trail), destination = **where the provider is heading for them**, resolved once per booking as drop-off address → pickup address → the booker's saved account address → this device (`addressToPoint`/`getCurrentPosition`; all four failing shows a "add an address" note instead of an ETA). An **`ArrivalEta` card** above the map turns the route into "~12 min away · 3.4 km · around 14:32" — the minutes come from OSRM's driving duration (`routeSummary.mins`, null on the straight-line fallback → distance only) and tick down locally between re-routes via the `at` timestamp. Tapping "Show on map" on an add-on re-points the destination (booker rows stay read-only for completion). Waiting → LIVE → ended states are still driven by the `TrackingStarted`/`TrackingEnded` hub events. Entry points: PartnerHub "Live Session" card + live banner; Profile menu item (shown only while a booking of theirs is in progress). Caveats: BACKEND_GAPS B7. |
| PromotionsScreen | `screens/promotions-screen/containers/` | **API-wired (offers only)** — loads `service-discounts` as offer cards (+ mock boost/featured); pause/resume toggles `isEnabled`. Both **Percent and Fixed** discounts render (`formatOfferAmount` → "20% OFF" / "$10 OFF"). **CreatePromotion** is a real offer form (pick a provider service → Percentage/Fixed toggle → amount → start + optional end date via `DatePicker` → `createServiceDiscount`). **EditPromotion** edits a backed offer's type/amount/date-range (`updateServiceDiscount`) or deletes it. boost/featured/analytics are mock (BACKEND_GAPS PR1–PR4) |
| CreateGroupRequestScreen | `screens/group-requests-screen/containers/CreateGroupRequestScreen.tsx` | **"Ask several providers at once"** (route `CreateGroupRequest`, params `{ serviceType?, filters?, priceTouched? }` — the browse state handed over by the CTA). **Web: one page** — three `FormCard` sections (what & when / who / details) beside a **sticky** summary aside holding the Send button; the screen has **no ScrollView of its own on web**, because a scroll container between the aside and ScreenLayout's page scroller stops `position: sticky` from holding (verified: Send stayed at y≈373 after scrolling 1800px). **Phone: three steps** with the PartnerApplication progress header. "Who" is a server-paged candidate list (`getServicesPage` with the same filter mapping as Search, `SearchFilters` via `FilterModal` with `hideServiceTypes`) or the map (`MapViewComponent` in **selection mode**: `selectedIds` + `onToggleSelect`, pins drawn filled when picked), plus the "Send to every matching provider" checkbox. Under it the list **stays tickable**: every row starts ticked, and unticking one leaves that row's **provider** out (sent as `excludedProviderIds`; the summary and the owner's card say "except …"); turning it on starts from everyone again. A **name search** narrows the list in both modes (hundreds of providers share a type); under "every matching" it only helps find someone to leave out — the server stores filters, not a name. The selection rules live in `useProviderSelection` and the Where rules in `useRequestPlace` (both in `screens/group-requests-screen/`, unit-tested in `__tests__/groupRequestHooks.test.ts`). On the web layout the body carries `gutter.px` — `ScreenLayout` pads only the header, and without it the cards sat flush against the sidebar. The route's linking entry parses `serviceType` to a number and keeps the `filters` object out of the URL. Map pins are drawn from the current selection when markers are (re)built, so a picked provider stays picked when results page in. The rows' checked state goes out as `aria-checked` — react-native-web 0.21 drops `accessibilityState`, so without it a screen reader could not tell which providers are ticked (the type/pet chips likewise carry `aria-pressed`). **Where** offers the saved account address, the device's current location (reverse-geocoded, hidden when location is unavailable), "At the provider's" and a map pin; it **defaults by service type** — one that comes to the pet (Sitter, Walker, Transporter: `COMES_TO_THE_PET`) to the saved address, else the current location; boarding/hotel/grooming to the provider's — and follows the type until the owner picks for themselves. The chosen place is the request's address and becomes the booking's pickup; the summary shows it, and the map picker opens on it (`MapAddressPicker`'s `locateOnOpen={false}`) rather than jumping to the GPS fix. **No pets:** an "Add your pet first" card sends the owner to AddPet (`goBackOnSave`); pets reload on focus and the pet just added is chosen; with pets, a "+ Add pet" chip does the same. Terminal: `resetToScreen('MyGroupRequests')`. | **As soon as possible** (feedback 2026-10-18; route param `asap`): a *Pick a time* / *As soon as possible* switch under the pet; ASAP asks how long (30 min–3 h) and how long the request stays open (30 min–4 h), sends `isAsap` + `activeUntil` (now + open-for), and the server restamps the start; the candidate list is narrowed to providers working today (`availableOn`), the server's audience to those working before the deadline.
| MyGroupRequestsScreen | `screens/group-requests-screen/containers/MyGroupRequestsScreen.tsx` | The owner's requests (route `MyGroupRequests`; sidebar *My group requests*, Profile menu). Open / Past tabs, server-paged, with count badges. Shows each named provider's answer; Cancel while open (confirm dialog); **View booking** once taken. Each card says how far and how many it reached (`maxDistanceKm`, `reachedProviderCount`); an expired one says nobody took it and offers **Send again** (ASAP: `SendAgainDialog`, open longer and further, `sendGroupBookingRequestAgain`) or **Ask again** (planned: the form). The `GroupBookingRequestExpired` notification opens here. |
| GroupRequestsScreen | `screens/group-requests-screen/containers/GroupRequestsScreen.tsx` | The provider's Group requests (route `GroupRequests`; sidebar partner group, Partner Hub tile). Open (inbox) / Accepted / Declined tabs like the approval queues, server-paged. Cards badge **Asked you** (named) vs **Open request** (matched filters). Accept opens `AcceptGroupRequestDialog` (their eligible services, the owner's pick preselected, a duration when the service prices by option) and lands on the booking; decline takes an optional reason. | An ASAP request carries an **ASAP** badge and reads "As soon as possible · 1 h · open until 12:00" (`formatRequestWhen`); its accept dialog asks **When can you start?** (Right away / in N min, only offers before the deadline, rounded like the server: next whole minute + N) and sends `startInMinutes`.
| AdminNewRequestsScreen | `screens/admin-new-requests-screen/containers/` | **API-wired** — `getServiceProviders()` in `useFocusEffect`; pending/approved/rejected tabs split on `approvalStatus`; approve → `approveServiceProvider()` (+ certs), reject → `declineServiceProvider()` (record kept, shows in Rejected tab); applicant email from `contactEmail` **Paged from the server on both designs (2026-09):** `useModerationQueue` (per-tab `ApprovalStatus` + `Order`, pending oldest first / decided newest first, re-orderable via `SortMenu`, tab badges from `count*` one-row requests); the web design draws full-width `WebListRow` rows under a column header, the phone its cards. |
| ApplicationReviewScreen | (within admin-new-requests) | **API-wired** — approve → `approveServiceProvider()` (+ certs), reject → `declineServiceProvider()`, then `goBack()` (list refetches on focus) |
| AdminPartnersScreen | `screens/admin-partners-screen/containers/` | Admin partner management list **Paged from the server on both designs (2026-09):** approved providers newest first (re-orderable), name search server-side, exact service / review counts off the provider row (`serviceCount`, `reviewCount`) instead of tallying the first 200 of each; web rows (`PartnerRow`) vs phone cards. Timeout/ban stay session-only overrides. |
| AdminReviewsScreen | `screens/admin-reviews-screen/containers/` | **API-wired** — review moderation. `getReviews({ perPage: 200 })` on focus (uses the embedded `user`/`serviceProvider` includes to render each card); Pending/Approved/Declined tabs split on `approvalStatus`. Approve → `approveReview()` (POST /admin/reviews/{id}/approve), decline → a reason-input modal → `declineReview(id, reason)`. Reached from the AdminDashboard "Reviews" quick action. **Paged from the server on both designs (2026-09):** `useModerationQueue` (per-tab `ApprovalStatus` + `Order`, pending oldest first / decided newest first, re-orderable via `SortMenu`, tab badges from `count*` one-row requests); the web design draws full-width `WebListRow` rows under a column header, the phone its cards. |
| AdminAddPartnerScreen | `screens/admin-add-partner-screen/containers/` | Admin manually adds partner |
| LoginScreen | `screens/login-screen/containers/` | Email/username + password. No social sign-in: the Google/Facebook buttons were removed 2026-10-02 (placeholder client ids, no backend endpoint) — see `HARDCODED_VALUES.md` |
| RegisterScreen | `screens/register-screen/` | New user registration |
| VerifyEmailScreen | `screens/verify-email-screen/` | Email code verification |

---

## Shared Components — `components/shared/`

Always check this folder before creating a new component. If a new component is similar to an existing one, extend it or generalise it and add it here.

| Component | Key Props | Purpose |
|---|---|---|
| `Button` | `text?`, `children?`, `onPress`, `variant?` ('primary'\|'secondary'\|'outline'\|'ghost'), `icon?`, `iconPosition?`, `disabled?`, `className?` | Primary CTA button |
| `AppHeader` | `variant?` ('large'\|'standard'\|'compact'), `title?`, `subtitle?`, `showBackButton?`, `onBackPress?`, `showNotificationButton?`, `rightAction?`, `rounded?` | Navigation header, safe-area aware |
| `ScreenLayout` | `headerVariant?`, `headerTitle?`, `showBackButton?`, `onBackPress?`, `children`, `footer?`, `contentRounded?`, `safeAreaBg?`, `contentBg?` — **web-only, all inert on mobile:** `narrow?`, `webHeaderRight?`, `webBare?`, `webFixed?` | The root of every screen, in **both designs**. Mobile: green `AppHeader` (which owns the top inset) + rounded content sheet, which **must** stay opaque — it is pulled 32px up over the header and is what hides scrolled content behind it — and which reserves the bottom inset when the screen has no `footer` **and is not inside the tab navigator** (there the `TabBar` owns it). There is deliberately no `SafeAreaView`: see Safe areas. Web: `PageHeader` + `ContentContainer` (full width, or the centred form column with `narrow`), no safe area, no coloured slab — and `showNotificationButton` is **ignored**, because `TopBar` owns the bell. `webFixed`: the page itself does not scroll — the title stays and the body fills the rest of the window, scrolling its own parts (ServiceDetail: only the details move and the booking card beside it stays, feedback 2026-10-26; the scroll pane spans the whole width under the title with the card `position: sticky` in it, so the scrollbar is on the window edge rather than between the details and the card, feedback 2026-11-08). |
| `TabBar` | `state?`, `navigation?` (both supplied by the navigator) | Bottom tab bar of the **mobile design** — destinations from `navigation/navItems.ts`, role-gated via `useAuth()`. **Renders `null` above 768px**, where `SideNav` is the navigation. Mounted once as the tab navigator's `tabBar`, not by each screen — see the App.tsx notes. Reserves the bottom safe-area inset itself; content clears it with `useTabBarSpacing()`, never a hardcoded number. |
| `ContentContainer` | `narrow?`, `noPadding?` | The column the web design lays content in: **the full width beside the sidebar, inset by the one page gutter** (32), the way Search is, so lists, dashboards and details all start on the same left edge (pages used to pick a cap — 1360, 1600 — centred, so content started anywhere from 32 to 211px from the sidebar; feedback 2026-10-19). **Forms and text pages are `narrow`**: one centred column `FORM_WIDTH` (720) wide, title included, with **one field per row** — stretched full width a form was a band of 1,600px inputs, and paired fields read as two forms (feedback 2026-10-20). Narrow today: Add Pet, Account, Change/Forgot Password, Payment methods, Business profile, Add/Edit Service, Create/Edit Promotion, Partner application, Admin Add Partner, Book Service, Help, Terms/Privacy, the guest Profile. A form's card goes inside the page gutter so its edge lines up under the title. Plain padded `View` on mobile. |
| `ResponsiveGrid` | `columns?` ({mobile,tablet,desktop,wide}), `gap?` | Card lists as a breakpoint-driven grid — 1 column on a phone, 2 on a tablet, 3–4 on a desktop. **Every card list on the web design goes through here** so gutters and column counts are decided once. |
| `AdoptionAgreement*` | see the Community › Adoption section | The agreement's text, downloads, pop-up, cards and consent box (FE-AG1) |
| `ChoiceChips` / `MultiChoiceChips` | `label?`, `required?`, `hint?`, `options` (`{ value, label, icon? }[]`), `value` (one, or an array), `onChange`, `allowClear?` (single: pressing the chosen chip clears it), `disabled?`, `error?` | The shared "pick one" (a `radiogroup` of `radio` chips) and "pick any" (toggle buttons) rows. Wrap on every width, at least 44 px tall on phones, hover on the web. Use these instead of another local chip row (some from before remain, e.g. the service editor's `choiceChips`). |
| `ResponsiveModal` | `visible`, `onClose`, `dialogWidth?`, `mobilePresentation?` ('fullScreen' \| 'centered'), `dismissOnBackdropPress?` | Full-screen sheet on a phone, centred dialog on a desktop, with scrim-click and **Esc** dismissal. Use instead of a bare `<Modal>` — an unmodified one covers a 27" display to ask one question. |
| `FormIssues` | `issues` (`{ label?, message }` or strings), `compact?`, `className?` | **"To continue: …" — what still blocks a submit, beside the button it blocks** (feedback 2026-11-08). A field marked red only helps on screen; on a long form it was scrolled away and the button looked dead. **Rule: a primary action is never silently refused.** Either it stays pressable and pressing it lists what is missing here (Sign-up, Add Pet, Partner Application, Verify Email, the group-request accept), or, when it is greyed out, a line beside it says why (Book Service's `missingStep`, Live Session's start/end hints). `compact` is one line of names, for a pinned footer or a dialog. Server refusals already arrive readable (`parseApiError` lists a 422's `details[]`): show them with `getErrorMessage(e, fallback)`, never a fixed "Couldn't save". |
| `TwoColumn` | `aside`, `asideWidth?`, `gap?`, `asideFirstOnMobile?`, `asidePosition?` ('left'\|'right') | Main content beside a sticky side panel on web; stacked on mobile. **The panel only sticks when no ScrollView sits between it and the page scroller** — render the web body in a plain `View`. The shape most detail/form screens want on a wide window. Used **inside** a screen's body, not as a `ScreenLayout` prop — on mobile the panel has to live inside the screen's own ScrollView. `asidePosition='left'` is for a panel that *controls* the content rather than summarising it — the search filter rail. |
| `PageHeader` | `title?`, `subtitle?`, `showBackButton?`, `onBackPress?`, `actions?` | The web design's page-title block — what replaces the green `AppHeader` slab. Rendered by `ScreenLayout`; rarely used directly. |
| `Avatar` | `uri?`, `name?`, `size`, `placeholderClassName?`, `textClassName?`, `className?` | Profile photo with the initial **layered behind it**, never swapped for it. A swap makes the placeholder blink: it shows while the user record loads, is torn down the instant an `avatarUrl` arrives, then comes back via `onError` if the photo 404s. Pass an already-resolved `uri` (`resolveImageUrl`, or a locally-picked file); a failed or absent one just leaves the initial showing, and a new `uri` retries. **Use this for every avatar** — ProfileScreen and AccountScreen each had their own copy of the swap. |
| `ServiceCard` | `image`, `name`, `service`, `rating`, `reviews`, `price`, `distance?`, `badge?` ('popular'\|'deal'), `onPress` | 200px-wide provider card |
| `ServicePhoto` | `uri?`, `fit?` ('contain' default \| 'cover'), `thumbWidth?`, `thumbWidth?`, `radiusClass?`, `iconSize?` | Every service photo. **`contain` shows the whole photo on a blurred, enlarged copy of itself** (feedback 2026-10-18): partners upload portrait phone photos and every service frame is wide, so `cover` kept only the middle band — on the desktop hero a third of the photo. `cover` is for avatar-sized pet thumbnails. The paw placeholder sits behind either. **`thumbWidth` loads a smaller copy** (`thumbnailUrl` → `/files/{name}?w=`, our uploads only; 240/480/960 server-side): set it on every card and row, never on a hero or gallery (feedback 2026-10-21). |
| `SelectMenu` | `visible`, `onClose`, `anchor`, `title`, `options` (`{ key, label, selected?, onSelect }[]`), `align?`, `maxWidth?` | Choosing one value from a short list: a dropdown **under its field** on the web design, the bottom sheet on a phone (feedback 2026-10-21 — on a desktop the sheet covered the window to pick a service type). Pass the field as `anchor` with `anchorOf(event)` from the trigger's `onPress`. Used by the service form's type and duration, and Settings' language and currency (`align="end"`, `maxWidth`). |
| `AnchoredPopover` (+ `anchorOf`) | `visible`, `onClose`, `anchor` (element or ref), `width?`, `minWidth?`, `maxWidth?`, `maxHeight?`, `align?`, `scroll?` | The web design's dropdown panel: placed under the anchor in a transparent `Modal` (so no card or scroll pane clips it, and a click anywhere else closes it), content measured first so it opens **upwards** when it doesn't fit below; **Esc** and a window resize close it. Holds the web time pickers (working hours, quiet hours, group request), the group request's date picker and the phone field's country list. `TimePicker`/`DatePicker` take `bare` to drop their own card inside it. Phones keep their sheets and dialogs. |
| `SortMenu` + `DROPDOWN_ANCHOR` | `value`, `options`, `onChange` | Inline sort dropdown. **The row it opens from takes `style={DROPDOWN_ANCHOR}`** — `zIndex` plus, on Android, `elevation`: Android draws siblings in elevation order before zIndex, and list cards carry elevation (`shadow-sm`), so without it card text painted over the open menu (feedback 2026-10-18). |
| `ServiceResultRow` | `service`, `image`, `typeLabel`, `distance?`, `badge?`, `onPress` | **Web design only** — one search result as a full-width row: media / substance / decision. Carries what actually decides between two providers (description, accepted species, extras, live tracking, duration tiers, the struck-through pre-promotion price, the deposit due now) in place, instead of making the reader open each result. The phone keeps `ListView`'s compact card — at 390px these three regions each become a full-bleed block and one result fills a screenful. See the browse-list note under Key Conventions. |
| `GroupRequestCta` | `variant?` ('bar' \| 'banner'), `params?` | The way into "ask several providers at once", plus a **"Need someone now?"** button that opens the form on *As soon as possible* (`asap: true`). `bar` sits above the Search results and hands the current filters to the form; `banner` sits under the Home category pills. |
| `SearchFilters` | `value`, `onChange`, `maxPrice`, `availableAddOns?`, `hideServiceTypes?`, `hideWhen?` | The filter controls with no chrome, fully controlled. **"When"** (feedback 2026-10-18): any day / today / tomorrow / a picked date (`date`, "YYYY-MM-DD") and Morning / Afternoon / Evening / Night (`timesOfDay`, `DayPeriod` flags; Night = past 22:00 or overnight) → the API's `AvailableOn` + `TimesOfDay` (a schedule match, not a capacity check); the group-request form hides it (`hideWhen`) because it states its own time. The searched `date` rides to the booking form: `serviceDetailParams(dto, date)` → ServiceDetail `?date=` → BookService opens on that day. Rendered in **two** places: the sticky rail beside the web results (applies on change) and inside `FilterModal` on a phone (held as a draft behind Apply). One copy is what stops the two offering different filters — which, now every filter is a query parameter, would be two different searches. Also exports `FilterState`, `EMPTY_FILTERS` and `activeFilterCount`. |
| `SeeMoreCard` | `onPress` | Trailing card in horizontal lists |
| `ServiceBubble` | `label`, `bg?`, `icon?`, `onPress?` | Circular icon + label (service type pill) |
| `Banner` | `title`, `description`, `image`, `color?` ('emerald'\|'pink'\|'red'\|'yellow'), `size?` | Colorful info banner |
| `DatePicker` | `value`, `onChange`, `onClose`, `isDarkMode`, `minDate?`, `maxDate?`, `isDateEnabled?` | Calendar month picker. A day the caller rules out (past, outside min/max, `isDateEnabled` false) is **never the starting selection**, and Done stays disabled until a pick: the booking form opens on today, and for a service closed today Done used to commit a day with no times. |
| `TimePicker` | `value`, `onChange`, `onClose`, `isDarkMode`, `minDate?` | Spinner hour/minute/AM-PM picker |
| `ServiceDetailView` | `service`, `isDarkMode`, `showBookButton?`, `onBookPress?` | Full service detail layout |
| `MapAddressPicker` | `visible`, `title`, `initialRegion`, `locateOnOpen?` (default true), `isDarkMode`, `onClose`, `onSelect(address, label)` | Full-screen map location picker — type an address to jump to it (`forwardGeocode`), or pan the map under a fixed centre pin; opens on the user's current location — or, with `locateOnOpen={false}`, on `initialRegion` (a saved address, a place already chosen: Account and the group request pass it so the map does not jump away from the user's own address) — with a "locate me" button. **`onSelect` and `onClose` fire in the same tick on confirm** — a caller's onClose must not read state set in onSelect (use a ref). On confirm, the centre is reverse-geocoded to an `AddressDto` via `services/geocoding.ts`. Platform-split: `.tsx` (react-native-maps) / `.web.tsx` (Google Maps, or OpenStreetMap when Google is unavailable, via `services/web-map.ts`). Used for booking pickup/drop-off. |
| `ReviewModal` | `visible`, `serviceName?`, `submitting?`, `onClose`, `onSubmit(rating, comment)` | Centered "rate your experience" dialog — tappable 1–5 stars (live Poor→Excellent label) + optional comment + Submit. Presentational; the parent owns the `createReview` call. Driven by the **`useReviewModal(onSubmitted?)`** hook (`hooks/useReviewModal.ts`), which owns the `{ target, submitting, open, close, submit }` lifecycle + the POST. Entry points: the in-app "Service completed" notification (auto-pops/on-tap), and the **Leave a Review** CTA on completed bookings in MyBookings + BookingDetails. |
| `BrandMark` | `size?`, `plated?`, `radius?`, `style?` | The PetBooker logo mark, for the three places the app brands itself (`AuthLayout`'s band, `SideNav`'s go-home corner, the phone Home header). **`plated` is not decoration** — on `bg-brand-500` the mark's light-green half all but disappears, so on green it needs the white plate this draws; on a card or in dark mode it goes on bare. A paw glyph anywhere else is a *pet* placeholder, not a logo. See Brand assets. |
| `PetLoader` | `size?`, `label?`, `surface?`, `style?` | The app's loading animation — a sitting puppy that wags, tilts its head and blinks, drawn in the same green line art as `assets/pattern-bg.png` so it belongs to the page it waits on. **Used for whole-list / whole-page waits**, via `ListState`; a spinner inside a button stays an `ActivityIndicator`. `surface` is what the outlines are filled with (defaults to the card colour) — pass the real background if the loader sits on something else, or the shapes stop occluding each other. |
| `Toast` (`Toast.tsx`) | `toast`, `isDarkMode`, `onDismiss` | Single presentational toast row (icon + message + dismiss) for the global overlay. **Don't render directly** — use `useToast()` (`context/ToastContext.tsx`) to show app-wide error/success/info toasts. See Context Providers. |
| `ListState` | `isLoading?`, `error?`, `isEmpty?`, `emptyIcon?`, `emptyMessage?`, `emptyHint?`, `emptyAction?` (`{ label, onPress }`), `loadingLabel?`, `children` | The loading → error → empty → content ladder every list screen needs; renders `children` only once all three are ruled out. **Use this instead of hand-writing the spinner/icon/message blocks** — they had drifted into two icon sizes and two greys across the screens that copied them. Also exports `LoadingState` (which renders `PetLoader`) and `MessageState` (same `hint`/`action` options) for a state needed on its own. **An empty list a new account will meet says what fills it** (`emptyHint`) and, where there is one, offers the way forward (`emptyAction`) — My Bookings' Upcoming opens Search; a first-run screen with nothing else on it uses `IllustratedEmptyState` (My Pets, My Services). |
| `FilterTabs` | `tabs`, `activeKey`, `onChange`, `counts` | Pill filter bar (icon + label + count badge, selected tab tinted with its status color) above a moderation list. `moderationTabs(rejectedLabelKey)` from the same file returns the shared pending/approved/rejected triad — the last tab's wording is a parameter because an application is *rejected* while a review is *declined*. |
| `StickyFooter` | `className?`, `style?`, `hideOnKeyboard?`, `pinnedOnWeb?`, `children` | A bottom CTA bar pinned over a screen's ScrollView. **On the web design it stops being pinned** and renders in the flow — a bar welded across a 1440px window is a phone artefact; screens needing a persistent action put it in a `TwoColumn` aside, which is sticky without spanning anything. Pass `pinnedOnWeb` for the exceptions. Owns the `absolute bottom-0 left-0 right-0` positioning **and unmounts itself while the keyboard is open** — the bar sits exactly where the ScrollView parks the focused input, so a pinned bar covered the field being typed into. Pass `hideOnKeyboard={false}` for a bar that must stay reachable above the keyboard. Reserves the bottom safe-area inset **only when nothing above it already has** (`BottomInsetReservedContext` — see Safe areas). **Never hand-write another `absolute bottom-0` bar** — and read the sticky-vs-in-flow rule under Key Conventions before reaching for this at all, because most screens should not have one. |

---

## Responsive layout — TWO designs from one codebase

The app renders a **mobile design** (bottom tab bar, one column, full-screen sheets) and a **web
design** (left sidebar + top bar, full-width multi-column content, dialogs). Same components, one
tree — there is no `HomeScreen.web.tsx`. **Full reference: [`WEB_LAYOUT.md`](WEB_LAYOUT.md).**

**Window width decides which, not platform** — `hooks/useResponsive.ts`:

```tsx
const { isMobile, isTablet, isDesktop, isWebLayout, mode, width } = useResponsive();
```

| width | mode | design |
|---|---|---|
| `<768` | `mobile` | bottom `TabBar`, 1 column |
| `768–1023` | `tablet` | collapsed icon rail, 2 columns |
| `>=1024` | `desktop` | full sidebar + top bar, 3–4 columns |

Branch on **`isWebLayout`** (tablet or desktop) unless a screen genuinely needs the phone
treatment on a tablet. A **native build is always `mobile`**, gated by the single
`RESPONSIVE_ON_NATIVE` constant in that file — flip it there, not per screen.

**Never use `Platform.OS === 'web'` for layout.** That check is for *capability* differences
(SecureStore vs localStorage, `react-native-maps` vs the Maps JS API, Esc key handling) and those
already live behind `.web.tsx` files and the service layer. Using it for layout puts a sidebar on
a phone browser, which is where shared booking links get opened.

**The shell** — `components/layout/AppShell.tsx` wraps `Stack.Navigator` in `App.tsx`, so `SideNav`
and `TopBar` mount once and never animate in over themselves during a stack push. Being outside
the navigator, neither can use `useNavigation`/`useNavigationState`; both go through
`navigation/navigateToNavItem.ts` (container ref). It draws no chrome on the mobile
design, on the sign-in screens (`AUTH_ROUTES`: Login, Register, Verify Email, Forgot Password,
Accept Invite — and while a signed-out start has no route yet), and for the routes in **`FULL_BLEED_ROUTES`** — today just the
partner celebration, which is a moment rather than a page and reads as a green panel in the
corner of the app when the chrome frames it. Unmounting the chrome is how a screen gets the whole
window; `position: fixed` is not, because a fixed box is positioned against the nearest
transformed ancestor and the navigator puts transforms on its scenes whenever anything animates.
**The wrappers around the navigator are the same in every case**; only the sidebar, top bar and
pattern come and go inside them. It used to return bare `children` when it drew no chrome, and
that change of parent rebuilt the whole navigator on every move between the two (a guest's
half-filled sign-up came back from the Legal page empty, Search lost its filters on the way to
Sign in, a resize across the breakpoint reset every screen; fixed 2026-11-12, pinned by
`shell.test.tsx` "keeps the screens it wraps").

**`navigation/navItems.ts` is the single source of truth for destinations.** `TabBar` takes the
`primary` group; `SideNav` takes all four groups (`primary` / `manage` / `partner` / `admin`) with
the same role gating. Add a destination there once — never to one bar only.

`TabBar` **renders `null` above 768px**. It is mounted once, as the tab navigator's `tabBar`
(see the App.tsx notes above) — not by the screens, which pass no footer.

**The rules are test-enforced.** `__tests__/responsive/conventions.test.ts` scans the source and
fails when a screen renders its own root without consulting `useResponsive`, when `Platform.OS` is
used outside its allowlisted capability cases, when a raw `<Modal>` has no Esc handling, when the
two nav bars stop sharing `navItems`, or when `RESPONSIVE_ON_NATIVE` moves. Each allowlist entry
carries a reason — add one deliberately, not to quiet the test.

**Signed-out screens** use `components/layout/AuthLayout.tsx` instead: `AppShell` is skipped for
them.

**Guests browse signed out** (app review G7). The signed-out stack in `App.tsx` opens on `MainTabs`
(Home) and also has `ServiceDetail` and `ProviderDetail`, beside the auth screens; the backend
answers those reads without a token (`IPublicRequest`). The rules:
- `navItems` takes `isGuest`: a guest's nav is Home, Search and Profile. The shell is drawn for a
  guest too, with **Sign up / Sign in** in the TopBar where the inbox and account menu are; the
  phone Home header has a Sign in pill instead of the bell and chat icons, and Home skips Recently
  Booked. Profile renders `GuestProfile` (what an account is for, Sign in, Create an account,
  Help, Terms, Privacy). Login has "Continue browsing without an account".
- **Anything that needs an account goes through `hooks/useRequireSignIn`** — Book Now and Message
  on Service Detail, the group-request CTA. A guest is sent to Login with the current page
  remembered (`pendingDeepLink`), and signing in or up returns to it; the post-sign-in effect skips
  the push when the user is already on that page (signing in from a guest page keeps it in the
  history). Provider Detail sends a guest to the service page rather than the booking form.
- **A link a guest can't open** (a booking, a chat) is held and the guest is sent to Login;
  `isGuestPath` (search, profile, services/:id, providers/:id) are opened directly and not held.
- **A request with no session at all goes without a token** (`apiAuthFetch` checks
  `session.hasSession()`): it used to try a refresh with nothing to refresh, "end" the session and
  show "Session expired" to someone who never signed in. Enums load signed out.

## Styling System

**NativeWind (Tailwind) — `tailwind.config.js`**

**`content` must list every folder that can hold a class NAME, not just the ones that hold JSX.**
It scans `App.tsx`, `components/`, `screens/`, `hooks/`, `context/`, `navigation/` and
`services/`. Tailwind only emits a rule for a class it has seen, and a `className` with no matching
rule is not an error — the element just renders unstyled. `hooks/useThemeColors.ts` **returns class
names**, and while `hooks/` was unscanned eleven of its twelve tokens survived only because the same
literal was also typed under `screens/`; the twelfth, light mode's `bg-[#F1F8F4]`, existed nowhere
else and resolved to transparent — which is what let scrolled content show through
`ScreenLayout`'s sheet and over the green header. `__tests__/responsive/tailwindContent.test.ts`
fails if a folder holding class names drops out of the list again.

Custom brand palette (green):
| Token | Hex | Usage |
|---|---|---|
| `brand-500` | `#00C870` | Primary green, main CTAs |
| `brand-400` | `#2CE07F` | Hover / lighter accents |
| `brand-600` | `#00A85A` | Active / pressed states |
| `brand-50` | `#E6FAF0` | Light backgrounds |
| `brand-900` | `#003822` | Dark text on brand |

**Dark mode — `hooks/useThemeColors.ts` is the single source of truth.**

Do NOT redefine `const cardBg = isDarkMode ? ... : ...` blocks inline. Get the palette from the hook:
```tsx
const { isDarkMode, bgColor, cardBg, textColor, subtextColor, inputBg, inputText, borderColor, placeholderColor } =
  useThemeColors();
```
- **Smart components / screens** → `useThemeColors()` (reads `ThemeContext` internally).
- **Dumb components that receive `isDarkMode` as a prop** (e.g. `ServiceDetailView`, `DatePicker`, schedule views) → `themeColors(isDarkMode)` — the pure, hook-free variant exported from the same file.

What the hook returns:
- **NativeWind class tokens** (for `className`): `bgColor`, `cardBg`, `textColor`, `subtextColor`, `inputBg`, `inputText`, `borderColor`.
- **`placeholderColor`** — raw hex, for `placeholderTextColor=`.
- **`hex`** — raw hex object (`bg`, `card`, `text`, `subtext`, `border`, `inputBg`, plus `mutedIcon` for a large empty-state glyph and `chipBg` for an inactive count badge) for `style={}` props / native components that can't take Tailwind classes (admin screens, pickers, maps).
- **`isDarkMode`** — so you don't need a second `useTheme()` call.

The same module also exports the **theme-independent brand palette**: **`BRAND`** (`50`/`400`/`500`/`600`/`900`, mirroring the `brand-*` Tailwind tokens) and **`BRAND_GREEN`** (= `BRAND[500]`, the default for spinners and active icons). Use a `brand-*` class wherever a `className` will do; reach for these only where a raw string is required — `color=` on an `Ionicons`/`ActivityIndicator`, a `style={}` value, or a native component. `#00C870` had been pasted into 200+ such places across 70 files.

Canonical values: screen bg `#0f1621`/`#F1F8F4`, card `#1a2332`/`white`, input `#243447`/`gray-50`, text `white`/`gray-900`, subtext `gray-400`/`gray-600`, border `gray-700`/`gray-200`.

**The light-mode ground is a green-tinted off-white, not white.** Page and card were both
`#ffffff`, which is why the app read as one flat white sheet — a card had nothing to be raised
against, and no brand colour appeared anywhere but the buttons. Keep `bgColor` for the page and
`cardBg` for surfaces on it; using `cardBg` as a page background loses the separation again.

Genuinely bespoke colors stay inline (sourced from the hook's `isDarkMode`): e.g. the brand-green header bg (`bg-brand-500`), `AppHeader`, `Banner` tiles, the `#F5F7FA` promotions/requests content bg. Screens with a brand header keep a local `bgColor = isDarkMode ? 'bg-[#1a2332]' : 'bg-brand-500'` and pull the canonical content bg as `bgColor: contentBg` from the hook.

**UI Consistency Rules:**
- Colors, fonts, and backgrounds must be consistent across the entire app — go through `useThemeColors()`
- Use `brand-*` tokens for all green/primary colors — never hardcode green hex values. Where a raw string is unavoidable (`color=`, `style={}`, native components), import `BRAND_GREEN`/`BRAND` from `hooks/useThemeColors` rather than re-typing the hex
- Use `ScreenLayout` as the root wrapper for every screen — it is what gives a screen **both** designs; one that opts out gets neither
- Branch layout on `useResponsive()`, **never** on `Platform.OS`. A card list is a `ResponsiveGrid`, a modal is a `ResponsiveModal`, and the content column is full width with the one page gutter — except a form or text page, which passes `narrow` and puts one field per row — see Responsive layout
- Use shared components from `components/shared/` whenever they fit — do not duplicate
- If a new component is needed and it could be reused elsewhere, add it to `components/shared/`

**Platform-specific files:**
- `.web.tsx` suffix = web-only (e.g. `WebDatePicker.web.tsx`, `MapView.web.tsx`)
- Metro bundler picks the right variant automatically — no manual platform checks needed for these
- These exist for **capability** differences (maps, pickers, storage), never for layout. Layout is
  decided by width through `useResponsive()` — see Responsive layout. There is no `*.web.tsx`
  variant of a screen, and adding one forks a screen that then drifts.

---

## Brand assets — `assets/` + `scripts/build-brand-assets.py`

The designer's hand-off is three 1254px squares in `assets/`, and **nothing loads them
directly**. They are opaque (PNG colour type 2, no alpha) with 150–350px of white padding baked
in, so used as-is they render as a white tile with a logo in it — on the green band, on a dark
card, anywhere. `scripts/build-brand-assets.py` derives every shipped asset from them: it cuts
the background away by flood-filling **inward from the corners**, which is the whole trick —
the dog's face inside the `p`, the cat's face inside the `B` and the calendar's card interior
are also white, and a plain "white → transparent" key punches holes straight through the mark.
Re-run it (`python scripts/build-brand-assets.py`, needs `pillow` + `numpy`) after any redraw
of a source file; don't hand-crop an output.

**Which source is right where** — the two marks are not interchangeable, and the difference is
size:

| Source | Use it for | Why |
|---|---|---|
| `logo_pB_small_calendar.png` | **The mark.** App icon, Android adaptive foreground, and every in-app `BrandMark` | Square, and the calendar frame is what says *booking*. Needs ~32px+ before the frame stops crowding the letters |
| `logo_pB_letters_only.png` | **The monogram.** Favicon, Android notification icon | Below ~32px the calendar frame eats the letters; the bare `pB` still reads at 16 |
| `logo_pB_full.png` | **The lockup.** Splash screen; anything with room that needs the *name* | The only one carrying "petBooker". Unreadable as an icon — it is a lockup, not a mark |

**The mark must never sit directly on brand green.** It is two greens, and the light-green `p`
and calendar frame land within a few percent of `bg-brand-500` — the mark reads as a floating
`B` with a smear beside it. On green it goes on a white plate, which is what
`<BrandMark plated />` draws. On a card, a page background or dark mode it has its own contrast
and goes on bare. The same trap is why `android.adaptiveIcon.backgroundColor` is `#FFFFFF` and
not the brand green it used to be: a green mark on a green plate is an empty launcher icon.

Generated, all overwritten by the script — `assets/brand/logo-{mark,monogram,lockup}.png`
(in-app, transparent), `assets/{icon,adaptive-icon,favicon,splash,notification-icon}.png`
(native/web, wired in `app.json`). `icon.png` is deliberately the one **without** an alpha
channel: iOS rejects a store icon that has one. `notification-icon.png` is a white-on-
transparent stencil because Android throws away the colour and renders the alpha as a flat
white mask — ship it the app icon and the tray shows a white blob.

A paw glyph elsewhere in the app is a **pet placeholder** (a missing pet photo), not a logo,
and stays a paw.

---

## Key Conventions

### API calls
- Public endpoints → `apiFetch`
- Authenticated endpoints → `apiAuthFetch`
- Never call `fetch()` directly

### Screen structure
- Every screen: `containers/` (smart) + optional `components/` (dumb)
- Data fetching lives in containers, never in presentational components

### State management
- No Redux/Zustand — all state is React component state + Context
- Data fetching: `useResource` / `usePagedList` over `services/cache.ts` — see **Server state** above (a bare `useEffect` fetch is the bug that replaced)
- Unmount cancellation: `let cancelled = false` + `return () => { cancelled = true; }`

### Paged lists, and where filtering belongs
Any list long enough to page uses **`usePagedList`** (accumulated rows, first-load vs appending, stale-response and double-fire guards) with **`LoadMoreFooter`** + `isNearBottom` on the ScrollView's `onScroll` — it loads the next page as the reader nears the bottom, with the footer button as the manual fallback. These screens are `ScrollView` + `.map()`, not `FlatList`, so there is no `onEndReached`.

**A filter on a paged list is a query parameter, never a `.filter()`.** The client only holds the pages that have arrived, so a client-side predicate narrows *those* rather than the search: a narrow filter shows a handful of matches out of page one, the "N found" count describes the loaded subset rather than the result set, and scrolling keeps pulling rows that are then thrown away. Sorting has the same problem and one more — the server's `Skip`/`Take` needs a **total** order (every sort ends on the row id) or a row can appear on two pages and another on none.

The one exception is a list that arrives **complete**: the Home rails return a single capped list with no paging, so narrowing them in the client filters the whole result set and is sound. `SearchScreen` distinguishes the two explicitly (`clientFiltered`) rather than leaving it to chance.

Filter *options* have the mirror-image trap: derive them from the current results and they collapse as you filter (filter by "Pickup" and every row offers Pickup, so that is the only chip left and there is no way back). They are facts about the catalogue, so they come from `GET /api/services/facets` (`getServiceFacets(types?)`: the price ceiling and every active extra, ~1 KB) — Search and the group-request form used to sample the 100 most expensive services for this (~190 KB per visit), which also missed every extra only cheaper services offer.

### Role checks
- Use `isAdmin` / `isPartner` booleans from `useAuth()` — never check `currentUser.roles` array directly
- **`isProviderProfile` = a managed partner** (created by Add Partner; a ProviderProfile login with **no `Domain.User`**). Their session has no user record, no notification-settings row and none of the User-group permissions, so any user-scoped read (`getUser`, `getNotificationSettings`, the customer's own bookings) answers 401. Guard such calls with `!isProviderProfile`, and send them to Business profile where others go to Account (TopBar menu, Profile menu, and `/account` itself redirects). Uploads work for them (the backend records the uploading profile).

### Tokens
- Never read/write tokens directly — always go through `services/token-storage.ts`
- Token renewal lives in `services/session.ts` only — never call `refreshAccessToken` from anywhere else. Concurrent refreshes with the one rotating refresh token used to sign users out (see **Sessions** below)

### Sessions — `services/session.ts`
- **One refresh in flight per app**, awaited by every caller (`apiAuthFetch`, the SignalR hubs' token factory, session restore), and on web serialised across tabs with a Web Lock; a tab that waited re-reads storage and reuses the other tab's token. The backend also honours a just-rotated refresh token for 60 s.
- **Only a refused refresh token (400/401/403) ends the session.** Offline, a 429 or a 5xx keeps the tokens — a network blip used to sign people out.
- **Restore renews.** `AuthContext` treats a stored refresh token as a session even when the access token has expired (a reload after 30 minutes used to land on Login).
- **Permissions follow the account.** A 401 on a token older than a minute renews once and retries; the `ServiceProviderApproved` / `ProviderBanned` / `ProviderUnbanned` notifications renew the token and re-read the user at once (an approved partner kept the customer view and 401s until signing in again; a ban now ends the session immediately).
- **Logout ends this device only** — `signOut()` sends its refresh token.
- **A password change keeps this device signed in.** The server ends every sign-in, this one's included, and answers with a new session, which `changePassword()` stores (`__tests__/changePassword.test.ts`). Before 2026-11-05 it discarded that reply and the app was signed out at its next refresh.

### Enums/lookups
- Always use `useEnums()` from `EnumsContext` — never call `fetchEnums()` directly

### Error handling
- Try-catch with specific messages
- **Never build an error string from a response body by hand — `parseApiError` owns every shape the API returns** (validation envelope, ModelState, `{ message }`/`{ detail }`/`{ title }`/`{ error }`, plain text). See the HTTP Layer section above for the resolution order and the field-labelling rule.
- The `fallback` you pass is what the user sees when the API says nothing usable, so make it name the action ("Couldn't cancel this booking.").
- **Every API call must surface its failure to the user — never swallow with a bare `console.warn`/`.catch(() => {})`.** Two display channels:
  - **Action/mutation errors** (create/update/delete/approve/confirm/submit, etc.) → `useToast().showError(getErrorMessage(e, '…'))`. Don't use `Alert.alert` for API errors (reserve `Alert` for confirmations, validation, permission prompts, and success dialogs that drive navigation).
  - **Fetch-on-mount (load) errors** → an inline error view in the screen body (icon + message), e.g. the pattern in `MyBookingsScreen`. Don't also toast.
  - **Exception — genuinely fail-soft secondary fetches** with a working fallback (Profile avatar, Home unread-count badge, an optimistic mark-as-read) may stay silent; primary data and user-triggered loads must not.



### Loading states
- `isLoading` boolean per screen/component
- Whole-page / whole-list waits go through `ListState` (→ `PetLoader`); a spinner inside a button stays an `ActivityIndicator`
- Disable submit buttons while loading

### Forms
- **Every form is wired with `useFormChain` (`hooks/useFormChain.ts`) so Enter works.** A mobile
  form is driven by thumbs, so its return key does nothing — and a browser user who types and
  presses Enter concludes the form is broken before they look for the button. The hook chains the
  inputs: **Enter advances, and submits from the last field**. On a phone the same wiring turns the
  return key into a working **Next**, so this is not a web-only nicety.
  ```tsx
  const form = useFormChain(['identifier', 'password'], handleSignIn);
  <TextInput {...form.field('identifier')} … />
  ```
  - Pass **the same handler the button calls**, guards included — Enter on an invalid form must do
    what clicking a disabled submit does, and duplicating the validation is how the two drift.
  - Pass the fields **currently on screen, in order**; a multi-step form passes the active step's.
  - Mark text areas `{ name: 'notes', multiline: true }` — there Enter means *newline*, and an
    unmarked one submits the form instead of starting a paragraph.
  - Keep pickers, date fields and composite controls (`PhoneInput`) out of the chain.
- Touched state: only show field errors after user has interacted with the field
- Visual feedback: red border (error), green border (valid), default (untouched)
- **Always use `DatePicker` (from `components/shared/DatePicker.tsx`) for any date input** — never use a plain `TextInput` for dates. Pass `isDarkMode`, `value`, `onChange`, and `onClose` props. For time inputs, use `TimePicker` from the same folder — **except booking start times**, which use `TimeSlotPicker` (`screens/book-service-screen/components/`) so unavailable slots are disabled based on existing bookings.

### Primary actions — sticky bar vs. in the flow
A CTA pinned to the bottom costs ~84px of **every** screenful for as long as the screen is open, and
(being an overlay) lands on top of whatever the user scrolls or focuses under it. That rent is worth
paying only where the action is the point of the screen:
- **Pin it** (`StickyFooter`) on **commitment** screens, where the user arrived to take one action
  and may decide at any scroll offset: ServiceDetail ("Book Now"), BookService ("Continue"),
  ReviewBooking ("Confirm Booking"). Burying the confirm button under a scroll on a checkout-shaped
  screen is the one case the industry is unanimous about.
- **Put it in the flow**, as the last element inside the ScrollView, on **forms** — the user has to
  reach the end to have filled the thing in, so a permanent bar buys nothing: AddPet ("Save Pet"),
  Account ("Save Changes"), PartnerApplication and AdminAddPartner (which were always in-flow).
  Give it `mt-2` and drop the ScrollView's `paddingBottom` back to `32` — the tall bottom padding
  exists only to clear a pinned bar.

### Safe areas — `hooks/useSafeAreaSpacing.ts` owns the numbers
- **Android draws edge-to-edge from Expo SDK 54 on**: the status bar and the system navigation bar
  are painted OVER the app, so nothing is kept clear unless the app keeps it clear.
- **Never use `SafeAreaView` from `react-native`** — it insets on **iOS only**, so on Android it is a
  plain `View` doing nothing. Every use of it has been removed. Take the inset explicitly instead:
  `useTopInset()` / `useBottomInset()` report the real value on both platforms (and 0 in a browser),
  so one expression is correct on every device.
- **The top inset belongs to whatever paints the top edge.** For a `ScreenLayout` screen that is
  `AppHeader`, which runs its green to the top of the window and pads its content by
  `insets.top + <variant spacing>`. A screen drawing its own coloured header (PartnerHub, Admin
  Dashboard, Admin Partners, ChatScreen, ServicePreview) does the same with `useTopInset()`.
  **Do not add it twice** — a screen inside `ScreenLayout` must not pad for the status bar itself.
- **The bottom inset is reserved exactly once per screen**, and `BottomInsetReservedContext` is what
  makes that checkable: `ScreenLayout` pads its content sheet when the screen has no `footer`, and a
  `StickyFooter` rendered inside that sheet then adds nothing. A `TabBar` passed as `footer` sits
  outside the sheet and keeps its own. Two reservations float the CTA a whole navigation bar off the
  bottom; none puts it under the system buttons.
- **A pinned bar's height is derived, never typed.** `useTabBarHeight()` / `useTabBarSpacing()`
  compute it from the bar's chrome, the label's line box scaled by the user's text-size setting, and
  the bottom inset. `paddingBottom: 100` had been copied across the tab screens; that number is what
  `useTabBarSpacing()` returns at text scale 1 with no navigation bar, and it grows correctly
  everywhere else.
- **This is the class of bug that only appears when you change handsets** — a gesture pill is ~16–24dp
  where three-button navigation is ~48dp — so it is invisible in day-to-day testing on one device.
  `__tests__/responsive/safeArea.test.tsx` asserts the geometry against fixed metrics (top 47,
  bottom 34) instead.

### Keyboard avoidance
- **Android draws edge-to-edge from Expo SDK 54 on, so the manifest's `adjustResize` is a no-op** — the window no longer shrinks when the IME opens, and the keyboard simply covers the focused field. Nothing about `softwareKeyboardLayoutMode` fixes this; the app has to handle the inset itself.
- **`react-native-keyboard-controller` is what handles it.** `KeyboardProvider` is mounted once in `App.tsx` around `NavigationContainer` — every `KeyboardAvoidingView` in the app depends on it and silently does nothing without it.
- **Screens built on `ScreenLayout` get this for free** (it wraps header + content + footer in `KeyboardAvoidingView behavior="padding"`): the body shrinks and the inner `ScrollView` scrolls the focused input into view. Pass `avoidKeyboard={false}` for a screen that manages the keyboard itself.
- **An `absolute bottom-0` CTA bar overlays the ScrollView rather than shortening it**, so when the keyboard shrinks the screen the ScrollView scrolls the focused input flush to its own bottom edge — under the bar. The primary fix is not to pin a CTA over a form at all (see the sticky-vs-in-flow rule under Key Conventions); where one is genuinely warranted, `StickyFooter` unmounts it for as long as the keyboard is up, which frees that strip and reflows nothing. An **in-flow** CTA never had the problem.
- **A screen that does NOT use `ScreenLayout`** (the auth screens, ChatScreen) needs its own `KeyboardAvoidingView` — import it from `react-native-keyboard-controller`, **never from `react-native`**, and use `behavior="padding"` on both platforms. RN's own version with `behavior="height"`/`undefined` on Android relies on the window resize that no longer happens.
- Adding this made the app depend on a native module: **a JS-only reload will not pick it up** — Expo Go can't run it, and a change here needs a fresh dev/EAS build.
### File uploads
- Always use `uploadFilesBulk()` for multiple files — more efficient than individual uploads. For photos that can add up past the API edge's 12 MB request limit (a listing's ten), use `uploadFilesInBatches()`
- Upload files before creating the entity (pet, service, etc.)

### Money & Currency — `services/currency.ts` is the single source of truth
- **Never write a currency symbol into JSX, a data constant, or a translation string.** A hardcoded `$` was wrong for every provider not pricing in dollars (it rendered 100 dinars as "$100"); a hardcoded `€` prefix was wrong for every currency whose symbol belongs *after* the number. Three i18n templates had a `$` baked in (`'${value} Off — {name}'`) — templates now take an already-formatted amount.
- **`services/currency.ts` is the only import path.** Don't re-export `formatMoney` from another module: a second equally-valid path is how it got buried in `services/bookings.ts` and re-invented as 17 hardcoded `$`s in the first place.
- A currency here is a symbol **plus its placement**: `USD`/`GBP` → prefix, tight (`$52`); `EUR` → suffix + space (`52 €`); `RSD` → `52 RSD`; `RUB` → `52 ₽`; an unknown code → `52 CHF`. Amounts round to ≤2 decimals with trailing zeros trimmed.
- **Numbers are the reader's** — `formatAmount`/`formatMoney` group and punctuate in the app language through `i18n/numbers.ts` (`formatNumber`): "1,200 RSD" / "1.200 RSD" / "1 200 RSD", "12.50 €" / "12,50 €" (it was `String(n)`). A whole amount shows no decimals, a fractional one the currency's full precision. Counts use `formatNumber` too.
- **Display** → `formatMoney(amount, currency)`. Pass the currency **that came with the data** (`ServiceDto.currency` via `serviceCurrency(svc)`, `ServiceDiscountDto.currency`, `BookingReadDto.priceCurrency`, `BookingQuote.priceCurrency`, a stats block's `currency`); omit it only for amounts the API doesn't stamp.
- **In a component** → `useCurrency(dataCurrency?)` → `{ code, money, perUnit, wrap, prefix, suffix, symbol, format }`. `money(n)` formats, `perUnit(n,'km')` gives `2 €/km`, `wrap('2K')` attaches the symbol to an already-abbreviated figure.
- **Price INPUTS** → `components/shared/CurrencyInput.tsx`, which puts the symbol on the conventional side of the `TextInput` (prefix currencies before it, suffix currencies after). Container/input/affix classes stay caller-controlled so a field's look doesn't change. For inputs that already have their own affix (the promo `%`), use `useCurrency().prefix` / `.suffix` directly.
- **Only money converts.** Ratings, counts, distances, durations and percentages are never currency-formatted.
- **Fallback chain**: the amount's own currency → the user's `preferredCurrency` (mirrored into the module by `AuthContext` via `registerDisplayCurrency`, the same pattern as `registerApiLanguage`) → `DEFAULT_CURRENCY` (`RSD`). Changing it in Settings calls `refreshUser()` so mounted screens re-render. Note this falls back to the *display preference*, not `BASE_CURRENCY`: an amount the server sent has already been converted into the caller's preference, so an RSD fallback would mislabel a converted EUR number. Use **`BASE_CURRENCY`** explicitly only where the UI means "what this will be charged as".
- **`ServiceDto.currency` is on the wire on every service read, the Home rails included (BACKEND_GAPS S8 resolved; re-verified live 2026-08-10)** — read it via `serviceCurrency(svc)` (`services/services.ts`), which returns `undefined` when a record doesn't say so the preference fallback still kicks in.
- **The API converts money BOTH WAYS, and a write must DECLARE its currency.** Storage is always RSD, but a GET converts every amount into the caller's `preferredCurrency` and stamps the code it used. A **write** converts *from* whatever `currency` the payload declares — and **omitting it means RSD**. So a form prefilled from a read holds display-currency numbers, and sending them back undeclared silently rescales them: verified live, a EUR viewer opening a service and saving it **unchanged** stored `0`. `services/currency.ts` exports **`declaredWriteCurrency(dataCurrency?)`** (the record's own code, else the display preference — both resolve from the same `preferredCurrency`, so they agree), and the write DTOs that carry a `currency` stamp it **in the service layer, not at call sites**: `createService`/`updateService` (the root governs the whole aggregate — nested `additionalServices`/`pricingOptions`/`discounts` must NOT declare their own), `create/updateServicePricingOption`, and `create/updateServiceDiscount` (only a **Fixed** discount's amount is money; a Percent one is left alone). A forgotten declaration doesn't fail loudly — it corrupts prices — so keep it in the service function.
- **Never compute a booking's price client-side.** `POST /api/bookings/quote` runs the same code that charges the booking and returns per-leg distances, itemized add-on lines, totals and deposit — use it for previews and render what the create call returns.
- **Discounts**: `DiscountType` is `0=Percent, 1=Fixed`, but `PercentAmount` **takes precedence over `Type`/`Amount`** server-side — prefer `percentAmount` when present, whatever `type` says (`formatOfferAmount` does).
- `SUPPORTED_CURRENCIES` (`RSD`/`EUR`/`USD`) is the user's *display* preference list (see `notifications.ts` `preferredCurrency`); payments are always RSD for now — **there is no conversion**, only relabelling.

### Payments
- Paying happens on **Booking Details** once the provider confirms (mock gateway — `services/payments.ts`); the online/cash choice at checkout only sets `paymentType` and charges nothing, which the Review screen does not yet say (review U3)
- A real payment provider is still to come: replace `AddCardForm` with its hosted card element

### Testing
- **There is a Jest suite** (`__tests__/`, `jest-expo` + React Native Testing Library): `npm test`.
  It is small and targeted, not a coverage exercise — the shared machinery and the behaviours that
  would otherwise be untestable by eye.
- `npx tsc --noEmit` and `npm run lint` are the other two gates. All three must be clean.
- **Anything touching layout must be asserted at both widths.** `__tests__/test-utils.tsx` exports
  `renderMobile` / `renderDesktop` / `renderTablet` and `describeBothLayouts`, which runs one block
  once per design. Mock `useWindowDimensions`, **never** `useResponsive` — stubbing the hook under
  test makes every breakpoint assertion vacuous. Full plan + the behaviour-difference register:
  [`WEB_LAYOUT_TESTING.md`](WEB_LAYOUT_TESTING.md).
- Manual regression walkthrough: [`E2E_MANUAL_TESTING.md`](E2E_MANUAL_TESTING.md), organised by role, with a *Known-broken* list so verified bugs are not re-filed.
- Run the backend suite first so an API fault is not mistaken for a UI one: `PetBookerBackend/scripts/e2e-all.ps1` (index: `PetBookerBackend/docs/e2e-testing-overview.md`).

---

## Build & Run

```bash
npm start            # Expo dev server (scan QR for device)
npm run web          # Web in browser
npm run android      # Android emulator/device
npm run ios          # iOS simulator/device
npm run lint         # ESLint + Prettier check
npm run format       # ESLint + Prettier auto-fix
npx tsc --noEmit     # Type-check
npm test             # Jest suite (npm run test:watch to iterate)

npm run build:android             # EAS cloud build → installable APK (preview profile)
npm run build:android:production  # EAS cloud build → .aab for Play Store
npm run update:preview            # EAS Update → OTA JS update to installed preview builds
npm run update:production         # EAS Update → OTA JS update to production builds
```

**Web deployment — see [`WEB_DEPLOYMENT.md`](WEB_DEPLOYMENT.md)** for serving the browser build
publicly (`npx expo export --platform web` → a static site behind Caddy on the backend's VM). Two
things that surprise people: the app gets its **own hostname**, separate from the API's, because
`navigation/linking.ts` routes collide with API routes (`/admin/partners` vs `GET /admin/users`,
`/bookings/7` vs `POST /bookings/7/confirm`) — which is also why the API must name that origin in
its CORS config; and every `EXPO_PUBLIC_*` value is **inlined into the bundle at export time**, so
changing the API URL is a rebuild, never a restart.

**Distributable builds — see [`ANDROID_BUILD.md`](ANDROID_BUILD.md)** for the full runbook (Expo
account, `eas init`, Maps key, FCM, Play Store checklist). The config split that supports it:
- `app.json` holds the static identity — name **PetBooker**, slug `petbooker`, package/bundle id
  **`com.petbooker.app`** (permanent once published to Play).
- `app.config.ts` layers on everything environment- or profile-dependent: the **native** Google
  Maps keys (`EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY` / `..._IOS_KEY` — separate from the web key,
  and kept out of this public repo), and `usesCleartextTraffic`, which is **on for
  development/preview and off for production**. A release APK otherwise refuses plain `http://`,
  so a test build against an unencrypted host would fail every request.
- **EAS Update (`expo-updates`) ships JS/TS + asset changes over the air** — `npm run update:preview`
  publishes to the `preview` channel, the channel that profile stamps into the APK, and installed
  builds apply it on next launch. **Native changes still need a rebuild**, and because
  `runtimeVersion` uses the `appVersion` policy, a change that adds or upgrades a native module must
  **bump `version` in app.json** in the same commit — otherwise the next OTA update reaches older
  binaries missing that native code and crashes them on launch.
- `eas.json` profiles: `preview` → standalone APK for sideloading, `production` → `.aab`.
  `EXPO_PUBLIC_API_BASE_URL` is baked in per profile from that file's `env` block — **changing the
  backend host means editing eas.json and rebuilding**, it is not runtime-configurable.

Environment: copy `.env.example` → `.env`, set `EXPO_PUBLIC_API_BASE_URL=http://localhost:5161` and optionally `EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY` (Google Maps JS key for the web maps; referrer-restricted to `http://localhost:8081/*`, so the web app must run on port 8081). Without a working key the web maps fall back to OpenStreetMap (`services/web-map.ts`) — the console says so once — rather than rendering "Map failed to load". `.env` is gitignored (real key) — `.env.example` is the committed template. Restart Expo after changing `.env`.

After non-trivial edits, run `npx tsc --noEmit` (and `npm run format`) before considering the work done.
