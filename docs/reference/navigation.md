# Navigation

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Navigation (React Navigation v7)


Root: Stack navigator with two branches, chosen by `isLoggedIn`.

**Signed out (a guest, app review G7):** `MainTabs` (Home, Search, Profile — the guest's sign-in page), `ServiceDetail`, `ProviderDetail`, `Login`, `Register`, `VerifyEmail`, `ForgotPassword`, `AcceptInvite`, `Legal`, `Help`. Anything else a link points at is held by `navigation/pendingDeepLink.ts` (`GUEST_PATH` lists what a guest opens directly, including every public Community path) and opened after sign-in.

**Signed in: MainTabs (bottom tab navigator) + stack screens**

Bottom tabs (see `components/shared/TabBar.tsx`) — the **mobile design's** navigation:

- `Home`, `Search` — every account with a user row (a managed business login has neither)
- `Community` — for every account but a business login (it has no consumer surface); see the Community section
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

**Back vs. Up — use `useAppNavigation()` (`hooks/useAppNavigation.ts`):** the app is one flat stack, so bare `goBack()` follows push _history_, which can re-enter a completed flow. Distinguish the two intents:

- **Back (history)** — linear drill-downs (Home → Detail → Book) use `goBack()`. `AppHeader`'s default back already guards with `canGoBack()` and falls back to Home, so it never no-ops.
- **Saved (a form with its own URL)** — close it with `leaveTo(parentRoute)`: back when there is history, else `popTo` the parent list. A bare `goBack()` does nothing on a form opened from its URL (a reload, a link), so the saved form stayed on screen and invited a duplicate save. Used by Create Offer, Add Partner, Change Password; Add Pet does the same by hand.
- **Done / Up (hierarchy)** — terminal screens must NOT `navigate()` back to a tab (that leaves the finished flow in history). Use `resetToTab(tab)` / `resetToScreen(route, params, tab)` to wipe the stack so back can't re-enter. Auth completion uses `navigation.reset({ index: 0, routes: [{ name: 'Login' }] })` (or `resetToAuth()`). Already applied to BookingConfirmed, ApplicationSubmitted, VerifyEmail, ForgotPassword. **A checkout reaches "Request sent!" by `resetToScreen('BookingConfirmed', …)`**: pushed on top, Back from it returned to a live checkout (review 2026-12-16, T23).
- **Unsaved changes** (`hooks/useUnsavedChangesGuard.ts`, T23): a long form asks before it is left. `useFormBaseline(values)` says whether the values differ from the last clean state (the first render; call `markClean()` in the update that loads the form or saves it and stays, since the server normalises some values); `useUnsavedChangesGuard(dirty)` stops every removal of the screen (Back, the gesture, a sidebar `popTo`, a reset) with "Discard your changes?", and on the web asks the browser before a reload. Call its `release()` before leaving on purpose after a save. A form of several steps passes `previousStep`, so Back goes to the step before (and its header's `onBackPress` does the same). On the web the browser's Back moves the address before the navigator hears of it, and React Navigation doesn't move it back: Keep editing steps forward again. Used by the service editor, the adoption listing form, the partner application, Admin Add Partner, the business profile and Register. Remember: in React Navigation 7 `navigate()` to a screen lower in the stack pushes a new one and removes nothing; `popTo` removes.

Implementation notes (`App.tsx`):

- The whole stack is gated on `isLoggedIn`; while `isLoading` (session restore) — and again while the deep link resolves — a full-screen `PetLoader` splash is shown.
- `MainTabs` registers all six tabs (`Home`, `Search`, `Community`, `PartnerHub`, `AdminDashboard`, `Profile`; corrected 2026-12-19, it said five from before Community), shows at most five, and renders the custom `components/shared/TabBar.tsx` as the navigator's **`tabBar`** (the built-in one is measured at zero via `tabBarStyle: { display: 'none' }`). It used to be mounted per screen — `footer={<TabBar />}` in each of the five — which stopped working when tab switches became a slide: a bar inside a scene slides away with it. Mounted on the navigator there is exactly one, it sits above the scenes, and it owns its own bottom safe-area inset (it no longer has a screen's `SafeAreaView` above it). It still positions itself `absolute bottom-0`, so it overlays content and costs the scenes no height.
- **`AppShell` wraps `Stack.Navigator`**, so the web design's sidebar and top bar mount once instead of per screen — a per-screen sidebar would slide in over the sidebar already on screen during every stack push. Being outside the navigator it has no `useNavigation`, so it navigates through the container ref (`navigation/navigateToNavItem.ts`); a **tab** route must be addressed as `navigate('MainTabs', { screen: 'Home' })`, because the tab names do not exist at the root and navigating to a missing route silently does nothing.
- **Stack transitions are instant on the web design** (`animation: isWebLayout ? 'none' : 'slide_from_right'`). Sliding a screen in from the right echoes a phone gesture that does not exist in a browser, where the sidebar stays put and the slide only makes every navigation feel slow.
- **Tab screens stay mounted** — React Navigation 7 dropped `unmountOnBlur`, so a tab keeps its state and does NOT remount when you come back to it (the option sat in `MainTabs` doing nothing until 2026-08-24). Fetch in `useFocusEffect`, not `useEffect`, whenever a screen needs fresh data on return; see `MyPetsScreen`.
- **Tab switches slide horizontally, in the direction the tab sits in the bar** (`navigation/tabTransition.ts` → `useTabSlideOptions()`, applied in `MainTabs`): Search → Home brings Home in from the left, Home → Search brings Search in from the right. Replaced the hard cut that stood from 2026-08-24 to 2026-09-14.
  - **The travel distance is the whole rule.** The named presets (`'fade'`, `'shift'`) cross-_fade_ the scenes, and since the scenes are siblings neither can be drawn opaquely over the other — mid-switch both are partly transparent and each screen's card borders, shadows and section outlines ghost through the other. A full scene-width slide with no opacity change keeps the two scenes exactly adjacent, so they never overlap and nothing blends. Shorten the travel (`'shift'` moves 50px) and the ghosting is back.
  - **The travel is the window width, on both designs.** A scene is the whole window on a phone and the window minus the sidebar on the web, so this is exact on one and slightly generous on the other — deliberately, because the two errors are not equal: too short puts the scenes back on top of each other (the ghosting), while too long only delays the incoming screen, and `Easing.out` hides the sidebar's worth of overshoot in ~14ms of a 260ms slide. It used to subtract `SIDENAV_WIDTH.desktop`, which was exact until the sidebar became `fit-content` — it is sized by its labels now, so it varies by language, and subtracting a guess can subtract too little. Pinned by `__tests__/responsive/tabTransition.test.ts`, which asserts the travel is never shorter than the window.
  - No `animation` name is passed — naming one would supply that preset's interpolator as the default. `useReducedMotion` falls back to `animation: 'none'`.

---
