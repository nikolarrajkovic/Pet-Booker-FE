# Responsive layout, styling and brand assets

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Responsive layout — TWO designs from one codebase


The app renders a **mobile design** (bottom tab bar, one column, full-screen sheets) and a **web
design** (left sidebar + top bar, full-width multi-column content, dialogs). Same components, one
tree — there is no `HomeScreen.web.tsx`. **Full reference: [`WEB_LAYOUT.md`](../../WEB_LAYOUT.md).**

**Window width decides which, not platform** — `hooks/useResponsive.ts`:

```tsx
const { isMobile, isTablet, isDesktop, isWebLayout, mode, width } = useResponsive();
```

| width      | mode      | design                              |
| ---------- | --------- | ----------------------------------- |
| `<768`     | `mobile`  | bottom `TabBar`, 1 column           |
| `768–1023` | `tablet`  | collapsed icon rail, 2 columns      |
| `>=1024`   | `desktop` | full sidebar + top bar, 3–4 columns |

Branch on **`isWebLayout`** (tablet or desktop) unless a screen genuinely needs the phone
treatment on a tablet. A **native build is always `mobile`**, gated by the single
`RESPONSIVE_ON_NATIVE` constant in that file — flip it there, not per screen.

**Never use `Platform.OS === 'web'` for layout.** That check is for _capability_ differences
(SecureStore vs localStorage, the WebView map vs Leaflet in the page, Esc key handling) and those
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
| `brand-500` | `#00C870` | Primary green, main CTAs; link text in dark mode |
| `brand-400` | `#2CE07F` | Hover / lighter accents |
| `brand-600` | `#00A85A` | Active / pressed states |
| `brand-700` | `#007F42` | Link text in light mode (5.1:1 on white, 4.7:1 on the page) |
| `brand-50` | `#E6FAF0` | Light backgrounds |
| `brand-900` | `#003822` | Dark text on brand |

**Text on the green stays white** (the owner's decision, 2026-12-18): buttons, banners, chips
and the phone header keep white text and icons on the brand green, as before review
2026-12-16's T22, although that reads at about 2.2:1 (3.1:1 on `brand-600`), under WCAG AA's
4.5:1. T22 had written dark green on it, and was undone for this. **Green text on the page or a
card** must still read at 4.5:1: it takes the theme's **`linkText`** (`linkBorder` for an
outline, `hex.link` raw): `brand-700` in light mode, the brand green in dark mode, where
`brand-700` is 3.1:1 on a card. `__tests__/brandContrast.test.tsx` holds that half: the link
colours, the outline and ghost buttons, and no `text-brand-500`/`text-brand-600` class or `Text`
styled in the brand green or `#00A85A` anywhere. A pill that is always white takes
`text-brand-700` whatever the theme, since `linkText` is the brand green in dark mode.

**Dark mode — `hooks/useThemeColors.ts` is the single source of truth.**

Do NOT redefine `const cardBg = isDarkMode ? ... : ...` blocks inline. Get the palette from the hook:

```tsx
const {
  isDarkMode,
  bgColor,
  cardBg,
  textColor,
  subtextColor,
  inputBg,
  inputText,
  borderColor,
  placeholderColor,
} = useThemeColors();
```

- **Smart components / screens** → `useThemeColors()` (reads `ThemeContext` internally).
- **Dumb components that receive `isDarkMode` as a prop** (e.g. `ServiceDetailView`, `DatePicker`, schedule views) → `themeColors(isDarkMode)` — the pure, hook-free variant exported from the same file.

What the hook returns:

- **NativeWind class tokens** (for `className`): `bgColor`, `cardBg`, `textColor`, `subtextColor`, `inputBg`, `inputText`, `borderColor`, and `linkText`/`linkBorder` for green text and outlines on the page or a card.
- **`placeholderColor`** — raw hex, for `placeholderTextColor=`.
- **`hex`** — raw hex object (`bg`, `card`, `text`, `subtext`, `border`, `inputBg`, `link`, plus `mutedIcon` for a large empty-state glyph and `chipBg` for an inactive count badge) for `style={}` props / native components that can't take Tailwind classes (admin screens, pickers, maps).
- **`isDarkMode`** — so you don't need a second `useTheme()` call.

The same module also exports the **theme-independent brand palette**: **`BRAND`** (`50`/`400`/`500`/`600`/`700`/`900`, mirroring the `brand-*` Tailwind tokens) and **`BRAND_GREEN`** (= `BRAND[500]`, the default for spinners and active icons). Use a `brand-*` class wherever a `className` will do; reach for these only where a raw string is required — `color=` on an `Ionicons`/`ActivityIndicator`, a `style={}` value, or a native component. `#00C870` had been pasted into 200+ such places across 70 files.

Canonical values: screen bg `#0f1621`/`#F1F8F4`, card `#1a2332`/`white`, input `#243447`/`gray-50`, text `white`/`gray-900`, subtext `gray-400`/`gray-600`, border `gray-700`/`gray-200`.

**The light-mode ground is a green-tinted off-white, not white.** Page and card were both
`#ffffff`, which is why the app read as one flat white sheet — a card had nothing to be raised
against, and no brand colour appeared anywhere but the buttons. Keep `bgColor` for the page and
`cardBg` for surfaces on it; using `cardBg` as a page background loses the separation again.

Genuinely bespoke colors stay inline (sourced from the hook's `isDarkMode`): e.g. the brand-green header bg (`bg-brand-500`), `AppHeader`, `Banner` tiles, the `#F5F7FA` promotions/requests content bg. Screens with a brand header keep a local `bgColor = isDarkMode ? 'bg-[#1a2332]' : 'bg-brand-500'` and pull the canonical content bg as `bgColor: contentBg` from the hook.

**UI Consistency Rules:**

- Colors, fonts, and backgrounds must be consistent across the entire app — go through `useThemeColors()`
- **Every `TextInput` is named in its own tag** — `accessibilityLabel` from the visible label (a trailing required "*" dropped), or, for a field with no label, from its prompt. A spread does not name it: `{...form.field(name)}` carries the keyboard chain only. `CurrencyInput` and `PhoneInput` take the name as a required prop. `__tests__/screenReaderBasics.test.tsx` fails on a field without one (review 2026-12-16, T22)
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

| Source                       | Use it for                                                                        | Why                                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `logo_pB_small_calendar.png` | **The mark.** App icon, Android adaptive foreground, and every in-app `BrandMark` | Square, and the calendar frame is what says _booking_. Needs ~32px+ before the frame stops crowding the letters |
| `logo_pB_letters_only.png`   | **The monogram.** Favicon, Android notification icon                              | Below ~32px the calendar frame eats the letters; the bare `pB` still reads at 16                                |
| `logo_pB_full.png`           | **The lockup.** Splash screen; anything with room that needs the _name_           | The only one carrying "petBooker". Unreadable as an icon — it is a lockup, not a mark                           |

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
