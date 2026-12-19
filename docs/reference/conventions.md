# Conventions

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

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

**A filter on a paged list is a query parameter, never a `.filter()`.** The client only holds the pages that have arrived, so a client-side predicate narrows _those_ rather than the search: a narrow filter shows a handful of matches out of page one, the "N found" count describes the loaded subset rather than the result set, and scrolling keeps pulling rows that are then thrown away. Sorting has the same problem and one more — the server's `Skip`/`Take` needs a **total** order (every sort ends on the row id) or a row can appear on two pages and another on none.

The one exception is a list that arrives **complete**: the Home rails return a single capped list with no paging, so narrowing them in the client filters the whole result set and is sound. `SearchScreen` distinguishes the two explicitly (`clientFiltered`) rather than leaving it to chance.

Filter _options_ have the mirror-image trap: derive them from the current results and they collapse as you filter (filter by "Pickup" and every row offers Pickup, so that is the only chip left and there is no way back). They are facts about the catalogue, so they come from `GET /api/services/facets` (`getServiceFacets(types?)`: the price ceiling and every active extra, ~1 KB) — Search and the group-request form used to sample the 100 most expensive services for this (~190 KB per visit), which also missed every extra only cheaper services offer.

### Role checks

- Use `isAdmin` / `isPartner` booleans from `useAuth()` — never check `currentUser.roles` array directly
- **`isProviderProfile` = a managed partner** (created by Add Partner; a ProviderProfile login with **no `Domain.User`**). Their session has no user record, no notification-settings row and none of the User-group permissions, so any user-scoped read (`getUser`, `getNotificationSettings`, the customer's own bookings) is refused (403 since T24, 401 before). Guard such calls with `!isProviderProfile`, and send them to Business profile where others go to Account (TopBar menu, Profile menu, and `/account` itself redirects). Uploads work for them (the backend records the uploading profile).

### Tokens

- Never read/write tokens directly — always go through `services/token-storage.ts`
- Token renewal lives in `services/session.ts` only — never call `refreshAccessToken` from anywhere else. Concurrent refreshes with the one rotating refresh token used to sign users out (see **Sessions** below)

### Sessions — `services/session.ts`

- **One refresh in flight per app**, awaited by every caller (`apiAuthFetch`, the SignalR hubs' token factory, session restore), and on web serialised across tabs with a Web Lock; a tab that waited re-reads storage and reuses the other tab's token. The backend also honours a just-rotated refresh token for 60 s.
- **Only a refused refresh token (400/401/403) ends the session.** Offline, a 429 or a 5xx keeps the tokens — a network blip used to sign people out.
- **Restore renews.** `AuthContext` treats a stored refresh token as a session even when the access token has expired (a reload after 30 minutes used to land on Login).
- **Permissions follow the account.** A 401 or 403 on a token older than a minute renews once and retries (403 since backend review 2026-12-16, T24); the `ServiceProviderApproved` / `ProviderBanned` / `ProviderUnbanned` notifications renew the token and re-read the user at once (an approved partner kept the customer view and 401s until signing in again; a ban now ends the session immediately).
- **Every request has a limit** (backend review 2026-12-16, T16): `apiFetch` aborts after `REQUEST_TIMEOUT_MS` (20 s; `UPLOAD_TIMEOUT_MS`, 120 s, for a `FormData` body) and reports it as a network failure (status 0), which screens already word as "can't reach the server"; a caller's own abort is passed through. A refresh a caller waits for gives up after `REFRESH_TIMEOUT_MS` (30 s), keeping the tokens, so a frozen tab holding the web lock no longer stalls every request. The limit covers the request until its headers arrive, not reading a slow body.
- **A signed-in screen with no tokens left ends the session** (`registerSignedInProbe`, set by `AuthContext`): `apiAuthFetch` used to call the API as a guest instead, answering the user's own screens with 401s and empty lists.
- **Signing in empties the cache first** (`services/begin-session.ts`): rows read as a guest kept their per-caller fields (`isMine`, `myRequest`) for up to 30 s.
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
  - Mark text areas `{ name: 'notes', multiline: true }` — there Enter means _newline_, and an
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
- A currency here is a symbol **plus its placement**: `USD`/`GBP` → prefix, tight (`$52.00`); `EUR` → suffix + space (`52.00 €`); `RSD` → `52.00 RSD`; `RUB` → `52.00 ₽`; an unknown code → `52.00 CHF`. **Amounts always show two decimals** (corrected 2026-12-19: this said trailing zeros were trimmed, which `formatAmount` stopped doing so the app and the server's emails agree to the fraction).
- **Numbers are the reader's** — `formatAmount`/`formatMoney` group and punctuate in the app language through `i18n/numbers.ts` (`formatNumber`): "1,200.00 RSD" / "1.200,00 RSD" / "1 200,00 RSD", "12.50 €" / "12,50 €" (it was `String(n)`), always with the currency's two decimals, as `DisplayMoney` writes them in notifications and emails. Counts use `formatNumber` too.
- **Typed amounts are read by `parseAmount` (`services/amount.ts`) only** (backend review 2026-12-16, T16): prices, fees, discounts, deposits, the giving form. It drops spaces, takes the last of a dot and a comma as the decimal mark, reads one separator before exactly three digits as thousands ("1.200" and "1,200" are 1200, "12,50" is 12.5) and refuses the rest (a sign, three decimals, a broken group). Never `parseFloat` a typed amount: it read "1.200" as 1.2. **A lower price in Adjust price needs a second press** after a warning (`screens/new-requests-screen/adjustPrice.ts`), because it applies at once, without the customer.
- **Display** → `formatMoney(amount, currency)`. Pass the currency **that came with the data** (`ServiceDto.currency` via `serviceCurrency(svc)`, `ServiceDiscountDto.currency`, `BookingReadDto.priceCurrency`, `BookingQuote.priceCurrency`, a stats block's `currency`); omit it only for amounts the API doesn't stamp.
- **In a component** → `useCurrency(dataCurrency?)` → `{ code, money, perUnit, wrap, prefix, suffix, symbol, format }`. `money(n)` formats, `perUnit(n,'km')` gives `2 €/km`, `wrap('2K')` attaches the symbol to an already-abbreviated figure.
- **Price INPUTS** → `components/shared/CurrencyInput.tsx`, which puts the symbol on the conventional side of the `TextInput` (prefix currencies before it, suffix currencies after). Container/input/affix classes stay caller-controlled so a field's look doesn't change. For inputs that already have their own affix (the promo `%`), use `useCurrency().prefix` / `.suffix` directly.
- **Only money converts.** Ratings, counts, distances, durations and percentages are never currency-formatted.
- **Fallback chain**: the amount's own currency → the user's `preferredCurrency` (mirrored into the module by `AuthContext` via `registerDisplayCurrency`, the same pattern as `registerApiLanguage`) → `DEFAULT_CURRENCY` (`RSD`). Changing it in Settings calls `refreshUser()` so mounted screens re-render. Note this falls back to the _display preference_, not `BASE_CURRENCY`: an amount the server sent has already been converted into the caller's preference, so an RSD fallback would mislabel a converted EUR number. Use **`BASE_CURRENCY`** explicitly only where the UI means "what this will be charged as".
- **`ServiceDto.currency` is on the wire on every service read, the Home rails included (BACKEND_GAPS S8 resolved; re-verified live 2026-08-10)** — read it via `serviceCurrency(svc)` (`services/services.ts`), which returns `undefined` when a record doesn't say so the preference fallback still kicks in.
- **The API converts money BOTH WAYS, and a write must DECLARE its currency.** Storage is always RSD, but a GET converts every amount into the caller's `preferredCurrency` and stamps the code it used. A **write** converts _from_ whatever `currency` the payload declares — and **omitting it means RSD**. So a form prefilled from a read holds display-currency numbers, and sending them back undeclared silently rescales them: verified live, a EUR viewer opening a service and saving it **unchanged** stored `0`. `services/currency.ts` exports **`declaredWriteCurrency(dataCurrency?)`** (the record's own code, else the display preference — both resolve from the same `preferredCurrency`, so they agree), and the write DTOs that carry a `currency` stamp it **in the service layer, not at call sites**: `createService`/`updateService` (the root governs the whole aggregate — nested `additionalServices`/`pricingOptions`/`discounts` must NOT declare their own), `create/updateServicePricingOption`, and `create/updateServiceDiscount` (only a **Fixed** discount's amount is money; a Percent one is left alone). A forgotten declaration doesn't fail loudly — it corrupts prices — so keep it in the service function.
- **Never compute a booking's price client-side.** `POST /api/bookings/quote` runs the same code that charges the booking and returns per-leg distances, itemized add-on lines, totals and deposit — use it for previews and render what the create call returns.
- **Discounts**: `DiscountType` is `0=Percent, 1=Fixed`, but `PercentAmount` **takes precedence over `Type`/`Amount`** server-side — prefer `percentAmount` when present, whatever `type` says (`formatOfferAmount` does).
- `SUPPORTED_CURRENCIES` (`RSD`/`EUR`/`USD`) is the user's _display_ preference list (see `notifications.ts` `preferredCurrency`); payments are always RSD for now — **there is no conversion**, only relabelling.

### Payments

- Paying happens on **Booking Details** once the provider confirms (mock gateway — `services/payments.ts`); the online/cash choice at checkout only sets `paymentType` and charges nothing, which the Review screen says under the payment choice ("Nothing is charged now…", or the cash note; corrected 2026-12-19, this said it didn't)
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
  [`WEB_LAYOUT_TESTING.md`](../../WEB_LAYOUT_TESTING.md).
- Manual regression walkthrough: [`E2E_MANUAL_TESTING.md`](../../E2E_MANUAL_TESTING.md), organised by role, with a _Known-broken_ list so verified bugs are not re-filed.
- Run the backend suite first so an API fault is not mistaken for a UI one: `PetBookerBackend/scripts/e2e-all.ps1` (index: `PetBookerBackend/docs/e2e-testing-overview.md`).

---
