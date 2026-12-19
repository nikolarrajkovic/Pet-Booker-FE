# Context providers and hooks

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Context Providers


**Every provider's value is a `useMemo` over `useCallback`s** (review 2026-12-16, T21): a new value object on every render re-renders every reader of the context, and a toast showing and going re-rendered most of the app twice. A new provider follows the same shape. The rows and cards of the paged lists are `React.memo` too; they only skip a redraw when their parent passes stable props, so prefer `useCallback` handlers there.

### `useAuth()` — `context/AuthContext.tsx`

| Value                                    | Type                  | Notes                                                                                                                                                                                                                             |
| ---------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isLoggedIn`                             | boolean               |                                                                                                                                                                                                                                   |
| `isLoading`                              | boolean               | True during session restore on app start                                                                                                                                                                                          |
| `isAdmin`                                | boolean               | Derived from `currentUser.roles.includes('Admin')`                                                                                                                                                                                |
| `isPartner`                              | boolean               | `currentUser.groups` contains `'ServiceProvider'` (a `'Partner'` role is the fallback). `/auth/me` reports the group as soon as an admin approves, but the access token's role claims only follow on the next refresh — review S3 |
| `isProviderProfile`                      | boolean               | A managed partner login with no `Domain.User` (`providerProfileId > 0`) — see Role checks                                                                                                                                         |
| `currentUser`                            | `CurrentUser \| null` |                                                                                                                                                                                                                                   |
| `signIn(accessToken, refreshToken?)`     | fn                    | Saves tokens + calls getMe()                                                                                                                                                                                                      |
| `signInWithCredentials(email, password)` | fn                    | Calls loginWithEmailPassword + signIn                                                                                                                                                                                             |
| `signOut()`                              | fn                    | clearTokens() + reset state                                                                                                                                                                                                       |
| `refreshUser()`                          | fn                    | Re-fetches `getMe()` and updates `currentUser` (used after profile edits)                                                                                                                                                         |

Auth flow:

1. On app start: check `getAccessToken()` → if valid, call `getMe()` → restore session. **An expired access token is not refreshed here**, so a reload after 30 minutes lands on Login although the refresh token is valid (review S2)
2. Login: `signInWithCredentials` → save tokens → `getMe()` → `isLoggedIn = true`
3. Register: POST `/auth/register` → VerifyEmail screen (email param; the password held in memory) → `confirmEmail(email, code, password)` → signed in
4. Logout: `clearTokens()` + reset state → navigate to Login
5. Token refresh: `services/session.ts`, shared by `apiAuthFetch`, the hubs and step 1 — see **Sessions** under Key Conventions. The session ends only when the server refuses the refresh token

### `useEnums()` — `context/EnumsContext.tsx`

| Value       | Type                |
| ----------- | ------------------- |
| `enums`     | `EnumsData \| null` |
| `isLoading` | boolean             |

Fetched once per login session. Reset to null on logout.

### `useTheme()` — `context/ThemeContext.tsx`

| Value            | Type    |
| ---------------- | ------- |
| `isDarkMode`     | boolean |
| `toggleDarkMode` | fn      |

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

**Read out, and up long enough to read** (review 2026-12-16, T22): the overlay is an `aria-live="polite"` region, so the web and Android read a toast as it appears; iOS has no live regions, so `showToast` announces it with `AccessibilityInfo.announceForAccessibility`. An error stays **10 s** (`ERROR_DISMISS_MS`), success and info 4.5 s.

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

App-wide i18n. `LocaleProvider` is mounted in `App.tsx` just inside `ThemeProvider` (above `ToastProvider`/`AuthProvider`) so every screen **and** those contexts can translate. Supports **English, Serbian (Latin — Srpski), Russian**. On the web it also sets `<html lang>` to the language (`sr-Latn` for Serbian), so a screen reader reads each in its own voice (review 2026-12-16, T22).
| Value | Type | Notes |
|---|---|---|
| `t(key, params?)` | `(TranslationKey, {…}) => string` | Dot-path lookup, e.g. `t('login.signIn')`; interpolates `{name}` tokens from `params`. Falls back to English, then the key. |
| `tPlural(n, { one, few, many }, params?)` | fn | A counted phrase in the form its number takes (`i18n/plural.ts`, CLDR integer rules: English one/other, Serbian and Russian one/few/many — 1·21 / 2–4·22–24 / the rest, 11–14 included). The count is passed as both `{n}` and `{count}`. English repeats its plural as `few`. |
| `tEnum(enumName, value, fallback?)` | fn | Localizes an enum/lookup term by numeric value, e.g. `tEnum('serviceProviderType', svc.type)`. Falls back to the backend `name` you pass. |
| `language` | `'en' \| 'sr' \| 'ru'` | Active language. |
| `setLanguage(lang)` | fn | Persists (`services/locale-storage.ts`) + re-renders. |
| `hasChosen` | boolean | False until the user picks a language → drives the first-run chooser. |
| `isLoading` | boolean | True while the persisted language restores on app start. |

**Dictionaries live in `i18n/`**: `en.ts` (canonical shape — `TranslationDict = typeof en`), `sr.ts`, `ru.ts` (typed as `TranslationDict`, so a missing key is a **compile error** → translations stay in parity). Sections are flat string records (2-level keys `section.key`); the one exception is `enums` (3-level, keyed by enum name → numeric value → label), resolved via `tEnum`. `i18n/index.ts` exports `translate`, `tEnumLabel`, `LANGUAGES`, and the key/enum types. **On the web only English is in the entry file** (review 2026-12-16, T21): `i18n/bundled.web.ts` fetches `sr`/`ru` with `import()` when the language is restored or chosen, and `LocaleContext` waits for `ensureLanguage` before it switches (or ends its loading state), so nothing draws in English first; on a phone and in Jest `i18n/bundled.ts` has all three from the start. Code outside React that reads a dictionary for a language other than the UI's calls `ensureLanguage` first, or gets English.

**Rules:**

- **Every NEW screen, component, or feature must ship fully translatable.** Any user-facing label, placeholder, button, alert, toast, empty state, or a11y label you add goes into **all three** dictionaries (`en.ts` + `sr.ts` + `ru.ts`) and is rendered via `t()`/`tEnum()` from day one — never land hardcoded English "to translate later". The `TranslationDict` typing makes a key missing from `sr.ts`/`ru.ts` a compile error, so `npx tsc --noEmit` is the check.
- **Never hardcode a user-facing string.** Add a key to `en.ts`/`sr.ts`/`ru.ts` and render it via `t()`. Enum/lookup labels use `tEnum()` (not the pure `providerTypeLabel`/`petTypeLabel` helpers, which stay English fallbacks for non-React code).
- Validators/data arrays hold **translation keys**, resolved with `t(key)` at render (cast dynamic keys `as any`).
- Backend free-text (service names/descriptions, user notes, API error messages from `getErrorMessage`) is **not** translated — it displays as stored/returned. `Alert`/toast copy that is a literal FE string **is** translated. The backend localizes _its_ strings from the **`Accept-Language`** header, which `services/http.ts` attaches automatically (see `registerApiLanguage`).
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
