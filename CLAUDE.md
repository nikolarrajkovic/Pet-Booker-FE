# PetBooker FE — Claude Instructions

**How this file works.** It holds the rules that bite: the ones that, broken, ship a bug the tests
won't catch. Each section ends with the page that keeps the detail, the reasons and the dated
history (`docs/reference/`, moved out of this file on 2026-12-19, backend review 2026-12-16, T26).
Read the page before working in its area, and keep both true: a new rule goes here in a line or two,
its story on the page.

**Read first**
- The backend's [`docs/reviews.md`](../PetBookerBackend/docs/reviews.md) and the latest review's
  tasks, [`docs/app-review-2026-12-16-tasks.md`](../PetBookerBackend/docs/app-review-2026-12-16-tasks.md)
  (T01-T27, with the app PRs). This repo's own review: [`docs/code-review-2026-10-14.md`](docs/code-review-2026-10-14.md).
- [`WEB_LAYOUT.md`](WEB_LAYOUT.md) and [`WEB_LAYOUT_TESTING.md`](WEB_LAYOUT_TESTING.md): the two
  designs and how both are tested.
- The backend's [`docs/community/README.md`](../PetBookerBackend/docs/community/README.md) before any
  Community work.

## Stack

- React Native with Expo SDK 54 (Android, iOS, web), TypeScript, NativeWind (Tailwind), React
  Navigation 7.
- No server-state library: a small in-house cache (`services/cache.ts`, `hooks/useResource.ts`,
  `hooks/usePagedList.ts`). No Redux or Zustand: component state and Context.
- The API base URL comes from `EXPO_PUBLIC_API_BASE_URL` (dev: `http://localhost:5161`).

```powershell
npm install
npx expo start --web            # or: npx expo start  (a phone build needs a dev/EAS build: native modules)
npx tsc --noEmit
npx eslint "**/*.{js,jsx,ts,tsx}" --max-warnings 0   # what CI runs; `npm run lint` lets warnings pass
npx prettier -c "**/*.{js,jsx,ts,tsx,json}"
npm test
```

All four must be clean. Builds, EAS profiles and over-the-air updates:
[`docs/reference/build-and-run.md`](docs/reference/build-and-run.md),
[`ANDROID_BUILD.md`](ANDROID_BUILD.md) and [`WEB_DEPLOYMENT.md`](WEB_DEPLOYMENT.md).

## Layout of the code

- A screen is `screens/<name>-screen/` with `containers/` (data, state, navigation) and optional
  `components/` (presentational). Fetching lives in containers only.
- **Check `components/shared/` before making a component**, and put a reusable one there.
- Services (`services/*.ts`) are the only place that talks to the API; contexts in `context/`;
  hooks in `hooks/`; navigation in `navigation/`; texts in `i18n/` (en, sr, ru).
- `App.tsx` loads the admin, partner and Community screens when first opened, so the web bundle
  stays small; a new screen in those areas joins that list.

Detail: [`docs/reference/project-layout.md`](docs/reference/project-layout.md),
[`docs/reference/components.md`](docs/reference/components.md),
[`docs/reference/screens.md`](docs/reference/screens.md).

## Server state

- **Read with `useResource` or `usePagedList`, never `useState` + `useEffect(load, [])`.** Screens
  stay mounted when you navigate away, so a mount-only fetch shows its first answer for the rest of
  the session. The cache dedupes, writes invalidate their resource automatically, and SignalR
  notifications refresh the screen the user is looking at.
- Form screens read with `revalidate: false`, so a background refresh doesn't overwrite typing.
- **A filter or sort on a paged list is a query parameter, never a `.filter()`** on the rows that
  happened to arrive. Only a list that arrives complete (the Home rails) may be narrowed on the
  device. Filter options come from `GET /api/services/facets`, not from the results.
- Long lists page as the reader scrolls (`usePagedList`, `LoadMoreFooter`, `isNearBottom`).

Detail: [`docs/reference/data-and-loading.md`](docs/reference/data-and-loading.md).

## Talking to the API

- **Write every call with the helpers in `services/http.ts`** (`apiJson`, `apiList`, `apiPage`,
  `apiVoid`, `apiRequest`): they build the URL and query, attach the token, parse errors and unwrap
  pages. Never call `fetch` directly; public calls go through `apiFetch`, signed-in ones through
  `apiAuthFetch`.
- **`parseApiError` owns every error shape** the API returns; never build a message from a body by
  hand. `ApiError` carries `status` and the error `code` (`hasCode`), so branch on codes, not text.
- **Sessions live in `services/session.ts` only:** one refresh in flight per app (and per browser,
  with a Web Lock); only a refused refresh token (400/401/403) ends the session, never a network
  error; a 401 or 403 on a token older than a minute renews once and retries (its groups may be
  behind, backend T24); every request times out (20 s, uploads 120 s); signing in empties the cache;
  logout ends this device only. Tokens are read and written only through `services/token-storage.ts`.
- **Never compute a booking's price on the device:** `POST /api/bookings/quote` runs the server's
  own pricing; render what it and the create call return.
- Enums come from `useEnums()`, never a direct fetch; what `/enums` publishes (each service type's
  extras, a health record's fields) is the only copy, so the app never keeps its own table.
- `services/` is documented file by file, with what each call sends and gets back.

Detail: [`docs/reference/services.md`](docs/reference/services.md) (its June 2026 lists of
"verified behaviours" and "endpoints not yet wired" are history now),
[`docs/reference/contexts-and-hooks.md`](docs/reference/contexts-and-hooks.md).

## Errors, loading and forms

- **Every failed call reaches the user.** A failed action → `useToast().showError(getErrorMessage(e,
  '<what failed>'))`; a failed load → an inline error view in the screen; only a secondary fetch with
  a working fallback may stay silent. The fallback text names the action ("Couldn't cancel this
  booking.").
- Dialogs go through `showAlert` (`services/alert`), which works on the web as well, for
  confirmations, validation and permission prompts, never for API errors. **Ask before anything the
  user can't take back** (accepting a request, declining a price, deleting).
- Whole-page waits use `ListState` (`PetLoader`); a busy button disables itself.
- **Every form is wired with `useFormChain`** so Enter advances and submits from the last field (the
  same handler the button calls); text areas are marked `multiline`.
- **A long form guards unsaved work** (`useFormBaseline` + `useUnsavedChangesGuard`, T23): Back, the
  gesture, a sidebar link and a reload ask first; call `release()` before leaving after a save. A
  form of several steps passes `previousStep`.
- Field errors show once a field has been touched. Dates use `DatePicker`, times `TimePicker`, and a
  booking's start `TimeSlotPicker`. Every `TextInput` is named in its own tag (`accessibilityLabel`
  from its visible label).
- A pinned `StickyFooter` only on commitment screens (service page, booking form, checkout); a
  form's submit goes at the end of the form.

Detail: [`docs/reference/conventions.md`](docs/reference/conventions.md).

## Navigation

- Guests have Home, Search and Profile, plus the catalogue's detail pages; signed in, the tabs
  depend on the role (at most five on screen, from `navigation/navItems.ts`, which both the tab bar
  and the sidebar read).
- **Back vs Up** (`hooks/useAppNavigation.ts`): `goUp()` for a drill-down; `leaveTo(parent)` to close
  a saved form (a bare `goBack()` does nothing on a form opened from its URL); **`resetToTab` /
  `resetToScreen` when a flow is finished**, so Back can't re-enter it (booking confirmed,
  application sent, sign-in steps).
- In React Navigation 7, `navigate()` to a screen lower in the stack pushes a new one; `popTo`
  goes back to it.
- Tab screens stay mounted: refresh on focus (`useFocusEffect` or the cache), not on mount.
- Every screen a user can reach has a URL (`navigation/linking.ts`); a screen carrying an in-flight
  object (the checkout) deliberately has none. A notification leads where
  `navigation/notificationRoute.ts` says.

Detail: [`docs/reference/navigation.md`](docs/reference/navigation.md).

## Two designs, styling and theme

- **One codebase, two designs, chosen by window width** (`useResponsive()`), **never by
  `Platform.OS`**, which is only for capability differences (`.web.tsx` files). Every screen's root
  is `ScreenLayout`. `__tests__/responsive/conventions.test.ts` enforces the rules on the source.
- **Colours come from `useThemeColors()`** (class tokens, `hex` raw colours, `isDarkMode`); never
  hand-write a dark-mode branch or a green hex. Green text on the page uses the theme's `linkText` /
  `hex.link` (4.5:1); **text on the brand green stays white** (the owner's decision, 2026-12-18).
  `__tests__/brandContrast.test.tsx` guards the link colours.
- Tailwind's `content` must list every folder that can hold a class name, or the class silently
  isn't generated.
- **Safe areas:** Android draws edge to edge; never use `react-native`'s `SafeAreaView`. Insets come
  from `useTopInset()` / `useBottomInset()`, the top one painted once by the header and the bottom
  one reserved once per screen. Keyboards: `react-native-keyboard-controller`'s
  `KeyboardAvoidingView` (`ScreenLayout` already has one).
- The brand mark never sits directly on the brand green.

Detail: [`docs/reference/design.md`](docs/reference/design.md).

## Money

- **`services/currency.ts` is the only way to show money** (`formatMoney`, `useCurrency`, the
  `CurrencyInput` field). Never write a currency symbol into JSX, data or a translation. Amounts
  always show two decimals, written the reader's way, as the server's emails do.
- Pass the currency that came with the data (`serviceCurrency(svc)`, `priceCurrency`, …). **A write
  declares its currency** (`declaredWriteCurrency`): the API converts reads into the viewer's
  currency and treats an undeclared write as RSD, so saving a form prefilled in euros rescaled it.
- Typed amounts are read only by `parseAmount` (`services/amount.ts`), never `parseFloat`.
- Payments are mocked; the customer pays on Booking Details once the partner confirms.
- **A checkout can combine services from different partners** (owner's decisions, 2026-12-21):
  each booking pays its own service's way (`screens/review-booking-screen/paymentPlan.ts`), and a
  later service can go ahead only with earlier appointments (`checkoutLinks.ts`, the "Go ahead only
  with" ticks at Review): if a ticked one is declined or not answered, the server calls this one off
  with a full refund. Only a checkout with links goes to `POST /api/bookings/checkout`; the rest
  stays on `/bookings/batch`.

Detail: [`docs/reference/conventions.md`](docs/reference/conventions.md) ("Money & Currency").

## Maps

**OpenStreetMap only, nothing Google can bill** (owner's decision 2026-12-13): Leaflet on the web,
the same page in a WebView on a phone, tiles from `services/map-tiles.ts`, geocoding by Nominatim or
the phone's own geocoder. The Google code is parked and imported by nothing. Before a booking, a
customer sees an exact pin only where the partner published a place.

Detail: [`docs/reference/maps.md`](docs/reference/maps.md).

## Community

Adoption (with fostering), health records, the forum, moderation and the giving pledge, designed in
the backend's `docs/community/`. A public build hides adoption and the forum until a support address
is set (`navigation/communityAreas.ts`); a guest acts through `hooks/useCommunityAction.ts`, which
sends them to sign in and resumes. Serbian says *udomljavanje* and a stay is *privremeni smeštaj*,
never *usvajanje*.

Detail: [`docs/reference/community.md`](docs/reference/community.md).

## Roles

- Use `isAdmin` / `isPartner` / `isProviderProfile` from `useAuth()`, never the roles array.
- **`isProviderProfile` is a managed partner** (made by Add Partner): no user record, so no
  user-scoped call (`getUser`, notification settings, the customer's bookings); they go to Business
  profile where others go to Account.

## Testing

- `__tests__/` (jest-expo + React Native Testing Library) is small and targeted. Write the failing
  test first.
- **Layout is asserted at both widths** (`describeBothLayouts`, `renderMobile` / `renderDesktop` in
  `__tests__/test-utils.tsx`); mock `useWindowDimensions`, never `useResponsive`.
- Visual goldens (`visual/`) run in CI in the Playwright image; re-capture deliberately when a
  change is meant to move pixels.
- Manual walkthrough by role: [`E2E_MANUAL_TESTING.md`](E2E_MANUAL_TESTING.md). Run the backend's
  e2e suite first so an API fault isn't mistaken for a UI one.
