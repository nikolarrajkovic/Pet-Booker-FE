# Manual E2E testing guide

How to walk the app end to end against a live backend, by role, with the expected result at each
step. There is a small Jest suite (`npm test`) covering the shared machinery, but it renders to a
tree, not a browser — it cannot see an overlapping sidebar, a missing hover state or a map that is
20px tall. So this walkthrough is still the front end's regression net.

**The app renders two designs** — mobile below 768px and web at and above it. Every section below
is a _per-design_ pass, and §9 is the layout pass that covers what only differs between them. See
[`WEB_LAYOUT.md`](WEB_LAYOUT.md) and [`WEB_LAYOUT_TESTING.md`](WEB_LAYOUT_TESTING.md).

The backend has a scripted suite that covers the API side — run it first, so a red screen here is
never mistaken for a backend fault:

```powershell
# in the PetBookerBackend repo
docker compose up -d --build authapi petbookerapi
.\scripts\e2e-all.ps1
```

See `PetBookerBackend/docs/e2e-testing-overview.md` for what that covers and which backend gaps
are already known.

## Setup

```bash
cp .env.example .env      # EXPO_PUBLIC_API_BASE_URL=http://localhost:5161
npm run web               # must be port 8081 - the backend's CORS list names it
```

| Thing                                | Where                         |
| ------------------------------------ | ----------------------------- |
| App (web)                            | http://localhost:8081         |
| Backend + Swagger                    | http://localhost:5161/swagger |
| MailHog (confirmation + reset codes) | http://localhost:8025         |
| Seq (backend logs)                   | http://localhost:5341         |

Seeded admin: **`admin` / `Admin123`**. To seed browsable demo data, run
`PetBookerBackend/scripts/seed-fe-demo.ps1`.

**Registration needs MailHog** — the confirm code is emailed, never shown in the UI. Register →
open MailHog → copy the 4–8 digit code → paste into VerifyEmail.

## Known-broken — do not re-report

Fixing any of these should also delete its row here. **K6 and K8 were retired on 2026-09-16**:
BookService now renders step 1, and the browse filters are server-side (`Types`, `MinPrice`/
`MaxPrice`, `MinRating`, `AcceptedSpecies`, `AdditionalServiceNames`, `OnSaleOnly`, `SortBy` all
travel on the query string — confirmed on the wire).

Verified live on 2026-08-06:

| #   | What you will see                                                           | Cause                                                                                 |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| K3  | Login screen says **"Pet Booker"**, the side-nav logo says **"PetBooker"**. | Brand strings never unified — see `HARDCODED_VALUES.md`. (The old "PawCare" is gone.) |
| K7  | Idling ~30 min logs you out with "Session expired. Please log in again."    | Access-token TTL is a hardcoded 30-minute guess rather than the JWT's `exp`.          |

**K9-K24 were all fixed on 2026-09-17** and their rows are kept below only until the fixes ship
— each one is a live regression check. K23 and K24 were found while verifying the others:

| #       | What you will see                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Cause |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| ~~K23~~ | ~~A provider's own **My Services** lists a flat extra under the SERVICE's name.~~ **FIXED 2026-09-17.** `AdditionalServiceEntry` now carries the persisted `name` through the editor: an extra that already has one keeps it on both display and save, and the derivation still owns naming for anything newly added. The worse half was the write — every editor save re-derived the name, so touching an unrelated field on the service silently renamed "Nail polish" to the service's own name for every customer and every bill line written afterwards. |       |
| ~~K24~~ | ~~A synthesized "Standard" pricing option is shown for a service that defines none.~~ **FIXED 2026-09-17.** That single tier is editor scaffolding so the form always has a price row to bind to; `UiService.hasPricingOptions` now distinguishes it from real `ServicePricingOption` rows, and the card shows a plain "Price" instead of inventing a tier.                                                                                                                                                                                                   |       |

Verified live on 2026-09-16 — full walkthrough, all four session kinds, both designs:

| #   | What you will see                                                                                                                                                                      | Cause                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K9  | A **managed ProviderProfile** login lands on a broken Home — "Couldn't load services — Missing permission for command 'HomeMostPopular'". My Services and Promotions are equally dead. | Every read a provider needs is `[UserGroupAuth(UserGroupType.User)]` only, while the matching write is `ServiceProvider`. See §4b and the backend gap register.                                                                                                                                                                                                                                                               |
| K10 | **No way to cancel a booking** as a pet owner, on any screen, at any width.                                                                                                            | `cancelBooking()` exists in `services/bookings.ts` but is called from nowhere. Step 3.11 cannot currently pass.                                                                                                                                                                                                                                                                                                               |
| K11 | Confirming your email drops you on **Login** instead of into the app.                                                                                                                  | `/auth/confirm-email` returns an access+refresh pair on purpose; `confirmEmail()` uses `apiVoid`, which never reads the body. Step 1.2 cannot currently pass.                                                                                                                                                                                                                                                                 |
| K12 | A username with an underscore (`mateja_test`) is rejected at registration.                                                                                                             | FE regex `/^[A-Za-z][A-Za-z0-9.]{2,19}$/` vs backend `^[A-Za-z](?!.*[_.]{2})[A-Za-z0-9._]{2,19}$`. Mirror gap: the FE _accepts_ `a..b`, which the backend rejects.                                                                                                                                                                                                                                                            |
| K13 | Picking a language in Settings applies it but **leaves the picker on screen**, and a second pick inside it does nothing.                                                               | The lingering modal is inert — close and reopen to change again. Hits the first-run chooser too.                                                                                                                                                                                                                                                                                                                              |
| K14 | The currency picker previews every option as the same number: "1200 RSD / 1200 € / $1200".                                                                                             | `CurrencyPicker.tsx` renders `formatMoney(1200, code)` per row with no conversion. Actual price display _is_ converted correctly — only the preview lies.                                                                                                                                                                                                                                                                     |
| K15 | A service with pricing options lists "from 3500 RSD" on Home/Search but "starting from 3000 RSD" on its detail page.                                                                   | `ServiceResultRow`/`ServiceCard` use `service.price ?? pricing.basePrice`; only ServiceDetail takes the cheapest option.                                                                                                                                                                                                                                                                                                      |
| K16 | BookService shows a **Total you cannot buy** until you pick a duration — 3500, when the options are 3000 and 4500.                                                                     | The initial total is the base price even though choosing an option is required.                                                                                                                                                                                                                                                                                                                                               |
| K17 | A slot inside the service's lead time is offered, and only fails at Confirm with a toast.                                                                                              | The grid disables _past_ slots but ignores `details.leadTimeHours` — which the detail screen already displays as "Book 2h ahead".                                                                                                                                                                                                                                                                                             |
| K18 | **A map that fails to load blocks the partner application**: Street Address is required and was settable only from the map picker.                                                     | The text-input fallback rendered only when _no_ map handler was wired, so with one wired the map was the single way to satisfy a required field — and the sheet's "Search address or place" needs the same SDK. Anything that stops Maps loading (no key, quota, outage, blocked script) left the application impossible to finish. **FIXED 2026-09-17**: the field is always typeable, with the map as a shortcut beside it. |
| K19 | A pet whose photo 404s renders as a blank box — on My Pets the text is pushed right of dead space; on BookingDetails a stray unlabelled pet name floats between sections.              | No missing-image fallback for pets. Service cards have a paw placeholder; pets do not.                                                                                                                                                                                                                                                                                                                                        |
| K20 | A burst of auth traffic from one IP logs you out on the next reload, and a login during it reports "Login failed. Please verify your credentials."                                     | `/auth/me` and `/auth/refresh` share the 20/60s brute-force bucket with `/auth/login`; `AuthContext` treats _any_ `/auth/me` failure as signed-out; and `loginWithEmailPassword` hardcodes a credentials message for every body-less error.                                                                                                                                                                                   |
| K21 | Add Pet demands Sex, Birth Date, Weight **and** Height; pressing Save with only the photo missing gives no visible feedback.                                                           | The backend requires only Name, Type, Breed and one photo. The form also does not scroll to an error that is off-screen — the photo field is at the top.                                                                                                                                                                                                                                                                      |
| K22 | "Booking Confirmed!" on a booking the provider has not seen yet, promising a confirmation email that never arrives.                                                                    | The booking is `ServiceRequestedByUser`/`Upcoming`; the owner is deliberately not emailed at creation (only the provider is). The wording also collides with the real `BookingConfirmed` notification sent later.                                                                                                                                                                                                             |

---

## 1. Auth & session

| #    | Step                                                                                                               | Expected                                                                                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1  | Register a new account                                                                                             | Redirects to VerifyEmail; a code arrives in MailHog                                                                                                                                                         |
| 1.2  | Enter the code                                                                                                     | Auto-logs in and lands on Home (no separate login step)                                                                                                                                                     |
| 1.3  | Enter a wrong code                                                                                                 | Inline error, stays on the screen                                                                                                                                                                           |
| 1.4  | Log out → log in with **username**, then with **email**                                                            | Both work (`identifier` accepts either)                                                                                                                                                                     |
| 1.5  | Log in with a wrong password 5+ times                                                                              | Lockout message naming a retry time                                                                                                                                                                         |
| 1.6  | Forgot Password → submit email                                                                                     | Reset token arrives in MailHog; step 2 accepts it pasted (no deep link — K7-adjacent, by design)                                                                                                            |
| 1.7  | Settings → Change Password, then re-login                                                                          | New password works, old one rejected                                                                                                                                                                        |
| 1.8  | Hard-refresh the browser while logged in                                                                           | Session survives (tokens in localStorage on web)                                                                                                                                                            |
| 1.9  | Hammer the auth endpoints from the same IP (e.g. run `scripts\e2e-all.ps1` in the background), then reload the app | Session survives. Today (K20) `/auth/me` shares the login rate-limit bucket, gets a 429, and `AuthContext`'s `catch` signs you out while valid tokens stay in localStorage                                  |
| 1.10 | Log in while that bucket is exhausted                                                                              | A "too many attempts, try again shortly" message. Today (K20) it reads "Login failed. Please verify your credentials." — the 429 body is empty and carries no `Retry-After`, so the hardcoded fallback wins |
| 1.11 | Click "Continue with Google" with popups blocked                                                                   | A visible error. Today the rejection is an uncaught promise and the button appears to do nothing; the client IDs are also still `YOUR_*_CLIENT_ID` placeholders                                             |

## 2. Discovery (user)

| #    | Step                                     | Expected                                                                                                                                                                                                    |
| ---- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1  | Home loads                               | Up to four rails render — Near You, Most Popular, Special Deals, Recently Booked. A rail with no data (empty **or** failed) is absent entirely, not a placeholder; one failing rail must not blank the page |
| 2.1b | Home with no data anywhere at all        | Exactly one placeholder, in the Near You rail — "couldn't load" + Retry (reloads every row) after a failure, "nothing near you yet" otherwise. No greeting/tagline card above the pills                     |
| 2.2  | Deny location permission, reload         | Near You falls back to the Belgrade default rather than spinning                                                                                                                                            |
| 2.3  | Tap a service card                       | **ServiceDetail** (not a provider screen) — hero, rating, price, About, provider block, add-ons, accepted pets, working hours, approved reviews                                                             |
| 2.4  | Check the reviews list                   | Only `Approved` reviews appear (the embed carries all statuses; filtering is client-side)                                                                                                                   |
| 2.5  | Search → type a query                    | Results filter; type/price/rating filters apply                                                                                                                                                             |
| 2.6  | Search → Map view                        | Pins only for services with a resolvable address; **no 0,0 markers**                                                                                                                                        |
| 2.7  | Open a service whose provider is Pending | Should not be reachable from Home/Search at all                                                                                                                                                             |

## 3. Booking (user)

| #    | Step                                       | Expected                                                                                                                                               |
| ---- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3.1  | ServiceDetail → Book Now                   | BookService with the service fixed (no "choose service" step)                                                                                          |
| 3.2  | Pick a date on an unscheduled weekday      | Greyed out / unselectable                                                                                                                              |
| 3.3  | Pick a scheduled weekday                   | Time slots appear, derived from `service.schedules`; already-booked slots disabled                                                                     |
| 3.4  | Select a **Pickup** or **Drop-off** add-on | Forces a map location pick before Continue                                                                                                             |
| 3.5  | Select a flat add-on                       | Total updates immediately                                                                                                                              |
| 3.6  | Continue with no pet                       | Blocked, prompts to add a pet                                                                                                                          |
| 3.7  | Review screen                              | `PriceBreakdown` lists service, discount, each add-on; per-km add-ons show Start fee / Distance / Free-distance credit reconciling to the add-on total |
| 3.8  | Confirm                                    | Booking created; BookingConfirmed screen                                                                                                               |
| 3.9  | MyBookings                                 | New booking under **Upcoming**                                                                                                                         |
| 3.10 | Open it → BookingDetails                   | Service, provider, status, date/time, pet, addresses, price breakdown all match what was booked                                                        |
| 3.11 | Cancel an upcoming booking                 | Moves to cancelled; provider sees it                                                                                                                   |

**Cross-check the money.** Before confirming, compare the FE total against
`POST /api/bookings/quote` in Swagger with the same selections — the quote is the same code path
that charges the booking, so any difference is a front-end pricing bug.

## 4. Partner

Become a partner: BecomePartner → PartnerApplication → submit, then approve it as admin (§5.1).

| #     | Step                                                                    | Expected                                                                                                                               |
| ----- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1   | PartnerHub                                                              | Earnings, clients, upcoming, rating (only when reviews > 0), pending count, activity feed                                              |
| 4.2   | MyServices → Add Service                                                | Saves with pricing, details, photos                                                                                                    |
| 4.3   | Add **Working Hours**, save, reopen                                     | Schedules persist and prefill                                                                                                          |
| 4.4   | Set **Service Location** via map pin, then via "Use my profile address" | Both save; the profile shortcut copies fields, never the address id                                                                    |
| 4.5   | Add pricing options (duration/price tiers)                              | Round-trip; bookings then require choosing one                                                                                         |
| 4.6   | Add a **PerDistance** add-on with no `distanceLeg`                      | Rejected (422) with a message naming the rule                                                                                          |
| 4.7   | NewRequests → Accept                                                    | Booking confirmed; appears in MySchedule                                                                                               |
| 4.8   | NewRequests → Decline with a reason                                     | Declined; reason stored                                                                                                                |
| 4.9   | MySchedule day/week/month                                               | Only real bookings. Kill the backend and reopen it: an **inline error**, never invented appointments                                   |
| 4.10  | Promotions → Create offer (Percent)                                     | Card reads "20% OFF"                                                                                                                   |
| 4.10b | Home → Special Deals for a discounted service                           | Badge shows the real cut ("15% OFF"), never "0 OFF" — legacy rows labelled Fixed but carrying a percent still render as the percentage |
| 4.11  | Promotions → Create offer (Fixed)                                       | Card reads "10 RSD OFF" (or the symbol for your display currency) — never "$"                                                          |
| 4.12  | Pause/resume an offer                                                   | Toggles `isEnabled`; the service's effective price follows                                                                             |

## 4b. Managed provider accounts (ProviderProfile)

**There are two kinds of provider and they are not interchangeable.** §4 covers the first; this
section covers the second, which was untested until 2026-09-16 and is where most provider bugs live.

| Kind                        | How it exists                                                                                          | Session shape                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User-partner**            | A pet owner who went through BecomePartner and was approved                                            | Has a `Domain.User` _and_ a `ServiceProvider`. Groups: `User` + `ServiceProvider`. `isPartner` true, `isProviderProfile` false                              |
| **Managed ProviderProfile** | Created by an admin via AdminAddPartner / `POST /admin/accounts` with `accountType: "ProviderProfile"` | Has **no** `Domain.User` at all. Group: `ServiceProvider` only. `/auth/me` returns a non-zero `providerProfileId`, so `useAuth().isProviderProfile` is true |

Seed one from the backend repo — it prints the login and is ready immediately, with no
email-confirm round trip:

```powershell
. .\scripts\e2e-bootstrap.ps1
$admin = Connect-Admin
New-ApprovedProviderAccount -AdminToken $admin -Type 4   # 0 Sitter 1 Walker 2 Boarder 3 PetHotel 4 Groomer 5 Transporter
```

| #    | Step                                                    | Expected                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4b.1 | First login                                             | PartnerWelcome tour → Partner Hub. Tour is one-time; a later login must not replay it                                                                                                                                 |
| 4b.2 | Partner Hub tiles                                       | Earnings, clients, appointments, rating — these are `ServiceProvider`-gated stats queries and **do** work                                                                                                             |
| 4b.3 | Open **My Services**                                    | Their own services list. **Currently K9**: 401 "Missing permission for command 'SearchServices'"                                                                                                                      |
| 4b.4 | Open **Promotions** for a provider with a live discount | The discount is listed and the counters are non-zero. **Currently K9**: a silent "No promotions yet" with all-zero tiles — worse than the visible error, because the provider believes they have no promotion running |
| 4b.5 | Tap the **Home** and **Search** tabs                    | Either they browse normally, or they are not shown at all. **Currently K9**: both error, and Home is the default landing tab                                                                                          |
| 4b.6 | Look at the sidebar / tab bar                           | **No** My Pets, My Bookings or Notification settings — this account has no user row, so all three 401. `NavRoles` has no `isProviderProfile` dimension, so today they are all offered                                 |
| 4b.7 | Open My Pets anyway                                     | Never the raw command name. Today: "Missing permission for command 'SearchPets'."                                                                                                                                     |
| 4b.8 | Requests → Accept a booking, then Messages              | Both work — `SearchBookings` and chat are correctly `ServiceProvider`-gated                                                                                                                                           |
| 4b.9 | Notifications                                           | `BookingRequested` and `ServiceProviderApproved` arrive and render                                                                                                                                                    |

**Per-type matrix.** Live tracking is the only behaviour that varies by provider type — enforced
by `Domain.LocationTracking.EligibleTypes`. Seed one of each and check the Add/Edit Service form:

| Type                               | `supportsLiveTracking` toggle | LiveSession                                               |
| ---------------------------------- | ----------------------------- | --------------------------------------------------------- |
| Sitter, Boarder, PetHotel, Groomer | Rejected (422) if set         | Never offered                                             |
| Walker, Transporter                | Accepted                      | Offered on a confirmed booking within 30 min of its start |

## 5. Admin

| #   | Step                                   | Expected                                                                                            |
| --- | -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 5.1 | AdminNewRequests → approve a partner   | Moves to Approved; their services become browsable                                                  |
| 5.2 | Reject a partner with a reason         | Moves to Rejected; record kept                                                                      |
| 5.3 | AdminDashboard tiles                   | Revenue all-time / this month, services scheduled, new + active partners; bar chart by service type |
| 5.4 | AdminReviews → approve / decline       | Approved reviews appear on the service; declined do not                                             |
| 5.5 | AdminAddPartner                        | Creates a login-ready account (no email-confirm round trip)                                         |
| 5.6 | Log in as that new account immediately | Works first try                                                                                     |

**Revenue sanity check.** Dashboard figures are RSD converted to your display currency. A figure
~117× larger than expected means the currency conversion regressed — that exact bug shipped once.

## 6. Live location

Needs a service with `supportsLiveTracking` (only **Walker** / **Transporter** types) and a
confirmed booking starting within 30 minutes.

| #   | Step                                                    | Expected                                                                                                                          |
| --- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 6.1 | Partner: LiveSession → Start earlier than 30 min before | Refused: "A service can be started at most 30 minutes before its scheduled start time."                                           |
| 6.2 | Partner: Start inside the window                        | Status → ServiceStarted; "Sharing live location" chip; countdown runs                                                             |
| 6.3 | User (second browser): open LiveSession                 | Provider marker moves; trail draws; ETA card shows minutes + km                                                                   |
| 6.4 | Deny location permission on the partner device          | Map falls back to the service address; on total failure shows "Can't access your location" + Retry — **never an endless spinner** |
| 6.5 | Partner: End                                            | Both sides flip to ended via the `TrackingEnded` hub event                                                                        |
| 6.6 | User: kill and reopen LiveSession mid-run               | Backfills from `GET /api/bookings/{id}/live-location`                                                                             |

## 7. Notifications

| #   | Step                                              | Expected                                                                  |
| --- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| 7.1 | Trigger a booking status change                   | In-app notification arrives live (no refetch); Home bell badge increments |
| 7.2 | Tap a booking notification                        | Marks read, deep-links to BookingDetails                                  |
| 7.3 | Complete a booking as partner                     | User gets a `ServiceCompleted` notification that opens a ReviewModal      |
| 7.4 | Submit the review, reopen the notification        | Modal suppressed (already reviewed) — falls back to BookingDetails        |
| 7.5 | Mark all read                                     | Badge clears                                                              |
| 7.6 | NotificationSettings → toggle each switch, reload | All persist                                                               |

## 7b. Health records (Community)

Health is live since FE-C4 (2026-12-14): the Community tab, the hub card, the sidebar item and the
My Pets footer show. A personal account with two pets, one of them with a vaccination whose next due
date is within a week; a managed business login; a guest. Rows 7b.14–7b.19 are the go-live's: run
them at 360, 390, 820, 1280 and 1920 wide, in sr and ru as well as en. Rows 7b.20–7b.30 are a
record's files (FE-H3); 7b.25–7b.29 are the PDF checks to run against the Sandbox API before FE-H3
merges, since its CSP is the deployed one.

| #     | Step                                                         | Expected                                                                                                                                  |
| ----- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 7b.1  | `/community/health` → Add record (header)                    | Two pets: "Which pet?" lists them. One pet: straight to its form. Each card has "Add a record for {name}" under it                        |
| 7b.2  | New record → Vaccination                                     | Folds to "Type: Vaccination · Change"; asks Protects against, Vaccine \*, Batch number, Valid until, Clinic, Vet, Next due, Notes         |
| 7b.3  | Save with Vaccine empty                                      | "Add the product or vaccine name." under the field and above Save; nothing sent                                                           |
| 7b.4  | Fill Vaccine, press "In 1 year", save                        | "Record saved"; back on the timeline; the record shows Upcoming with the date a year after the record's date                              |
| 7b.5  | Fill a vaccination, then Change → Weight, enter `12,5`, save | Saved as 12.5 kg; no vaccine details sent (the API refuses a detail a kind doesn't take); My Pets shows the new weight if it's the newest |
| 7b.6  | Set Valid until on an empty Next due                         | Next due fills with the same date                                                                                                         |
| 7b.7  | Next due within a week of today                              | Hint: "This is due within a week, so there's no early reminder." (otherwise "We'll remind you a week before.")                            |
| 7b.8  | Open the due vaccination → Log the next one                  | Form opens as Vaccination with its vaccine, clinic and vet; Completes shows that item; after saving, the old record reads Done            |
| 7b.9  | A due record → Remove the due date → confirm                 | "Due date removed"; the record stays with no due badge; every other detail unchanged                                                      |
| 7b.10 | A record → Edit → change a detail → save                     | Back on the record with the change; the URL was `/pets/:petId/health/:recordId/edit`                                                      |
| 7b.11 | A record → Delete → confirm                                  | Warned "It's erased at once and can't be restored."; back on the timeline, the record gone                                                |
| 7b.12 | Reload `/pets/:petId/health/new?type=2&followUpOf=:id`       | The follow-up form again, from the address alone                                                                                          |
| 7b.13 | A managed business login opens `/pets/1/health/new`          | "Health records need a personal account."                                                                                                 |
| 7b.14 | Signed in, the phone tab bar / the web sidebar               | Phone: a Community tab. Web: Community among the top items and a Community group with Health records. No Adoption or Forum item           |
| 7b.15 | Community tab                                                | One card, Health records, with the next due item ("Bela: Rabies in 3 days") or "Nothing due"; no quick actions                            |
| 7b.16 | My Pets                                                      | Each card has a Health records footer; Delete warns that the pet's health records go with it                                              |
| 7b.17 | Signed out, Community                                        | The card says "Sign in to keep your pets' vet history in one place."; pressing it asks to sign in, then lands on `/community/health`      |
| 7b.18 | A managed business login                                     | No Community tab and no Health records item; opening `/community` says "Community isn't available yet."                                   |
| 7b.19 | As the admin, the sidebar's Admin group                      | Reports and Giving are there (they follow any live area); no Adoption listings item                                                       |
| 7b.20 | A record → Edit → Add photo (two) and Add PDF (one) → Save   | "Uploading 1 of 3…", then "Record saved"; the record shows Files (3): two photo tiles and a PDF row with its size                         |
| 7b.21 | Add PDF with a file over 9 MB                                | "{name} is over 9 MB, so it wasn't added."; nothing added                                                                                 |
| 7b.22 | A record with 10 files → Edit                                | Add photo and Add PDF are off                                                                                                             |
| 7b.23 | Any record's form, with or without files                     | "Cover your JMBG before you add a photo or PDF of a passport or a registration form." under the files, always                             |
| 7b.24 | Tap a photo tile → Open                                      | The photo large in a dialog (web) or a sheet (phone); Open shows the original in a new tab / the browser                                  |
| 7b.25 | Open PDF in Chrome, Firefox and Safari (web, Sandbox API)    | B23: the PDF renders in the new tab. A blank or blocked tab anywhere: backend health-records.md §3.3.4, switch to download                |
| 7b.26 | Open PDF from the app on iOS (Safari) and Android (Chrome)   | iOS: the PDF renders. Android: it downloads or offers a viewer app. A blank page: the same switch                                         |
| 7b.27 | Copy the opened tab's address, wait 6 minutes, reload it     | 404: the link lasted five minutes                                                                                                         |
| 7b.28 | Seq and the Caddy access log after one open                  | The request line shows `token=[redacted]` / `token=REDACTED`, never the token                                                             |
| 7b.29 | Signed out, or as another member, open a file's `/files/…`   | 404, also with `?w=240`                                                                                                                   |
| 7b.30 | Edit → remove a file (×) → Save; then Delete the record      | One file fewer; the delete warns "It's erased at once with its files, and can't be restored."                                             |

## 7c. Terms and Privacy Policy (Community)

| #    | Step                                                                 | Expected                                                                                                         |
| ---- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 7c.1 | Signed out, open `/legal/terms`                                      | 11 sections: 9 "Community", 10 "Adoption", 11 "Changes and contact"; the version line reads `2026-12-14-draft-2` |
| 7c.2 | Build with `EXPO_PUBLIC_SUPPORT_EMAIL` set                           | Terms 9 and 11 and Privacy 9 name that address; Help & Support shows it                                          |
| 7c.3 | Build without it                                                     | The same sentences say "Help & Support in Settings"; no `{email}` anywhere                                       |
| 7c.4 | Switch to Serbian, then Russian, at 360 px                           | Same numbering; Serbian in Latin script, "udomljavanje" (never "usvajanje"), Russian "пристройство"              |
| 7c.5 | Release check, once the address exists: an OTA update (`eas update`) | Help & Support on the updated build shows the address (`eas update` reads `.env.local`, not `eas.json`)          |
| 7c.6 | `/legal/terms` and `/legal/privacy`, en, sr and ru (FE-L3)       | Terms 9 and Privacy 2, 4, 5 and 6 name the forum; posts stay as "Deleted member" / "Obrisan član" / "Удалённый участник"; Privacy 6 says a deleted post's text goes 30 days later |

## 7e. Adoption: the list and a listing (Community)

Adoption (with fostering) is live since FE-C3 (2026-12-14). Needs BE-1 on the stack and its seed (adoption-backend.md §8). Rows 7e.11–7e.18 are the go-live's: run them at 360, 390, 820, 1280 and 1920 wide, in sr and ru as well as en, on the staging web (no `EXPO_PUBLIC_RELEASE_STAGE`), and 7e.17 with a public build.

| #     | Step                                                           | Expected                                                                                |
| ----- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 7e.1  | Signed out, open `/community/adoption`                         | Approved listings, newest first; the free notice; the agreement card                    |
| 7e.2  | Phone: Filters → Dog, Female → Show results                    | One request with both filters; "Filters (2)"; nothing changes until Show results        |
| 7e.3  | Web: tick Parrot in the rail                                   | The list re-queries at once; the age filter disappears                                  |
| 7e.4  | Open a card                                                    | The listing: photos, facts, temperament and health in words, Listed by "Ana P."         |
| 7e.5  | As a guest, Request adoption                                   | Sign in, then the request form opens for that listing                                   |
| 7e.6  | As a business login                                            | No Add or Request; "Adoption needs a personal account…"                                 |
| 7e.7  | A Reserved listing / one you requested / your own              | The reserved reason and a disabled button / "View your request" / no request button     |
| 7e.8  | Open an id that isn't public (Pending, taken down)             | "This listing isn't available any more." and See other animals                          |
| 7e.9  | Share (web, and a phone build with `EXPO_PUBLIC_WEB_BASE_URL`) | The system share sheet, or "Link copied" on a browser without one                       |
| 7e.10 | 360, 390, 820, 1280, 1920 px; both themes; sr and ru           | Cards one per row on a phone; the rail and grid on the web; facts wrap; nothing clipped |
| 7e.11 | Signed out: the phone tab bar / the web sidebar                | Community; on the web a Community group with Adoption and Health records                |
| 7e.12 | Community tab, signed out and signed in                        | Adoption and Health records cards; List an animal and Responsible Adoption Agreement    |
| 7e.13 | A member with a request waiting / one accepted                 | The Adoption card says "1 new request" / "1 accepted request: see the contact"          |
| 7e.14 | As the admin: the Admin group and the Dashboard                | Adoption listings in the sidebar and a Dashboard tile with the pending count            |
| 7e.15 | Adoption's write switch off: List an animal → Save             | The API's refusal (`Community_Disabled`) under the form; nothing is listed              |
| 7e.16 | With `COMMUNITY_ADOPTION_WRITES=true`: List an animal → Save   | "Sent for review"; the admin's queue shows it; once approved it's on the public list    |
| 7e.17 | A public build with no support address                         | No Adoption anywhere (tab, hub, sidebar, admin items); Health records stays             |
| 7e.18 | Signed in: Settings                                            | Privacy & Security lists Blocked members (it shows while adoption or the forum is live) |

## 7f. Adoption: adding and managing a listing (Community)

Needs BE-1 on the stack. Sign in as a member with a pet and an address.

| #     | Step                                                                   | Expected                                                                                                    |
| ----- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 7f.1  | Open `/community/adoption/new`                                         | The free rule; Start from one of my pets; the city filled from the profile                                  |
| 7f.2  | Pick a pet                                                             | Its name, kind, breed, sex, birth date and own photos fill in                                               |
| 7f.3  | Send for review with nothing filled                                    | Each missing field says so; "To continue: …" above the button; nothing sent                                 |
| 7f.4  | A dog born 3 weeks ago                                                 | "Ready from" required, no earlier than 8 weeks of age; Size required                                        |
| 7f.5  | Situation: Found                                                       | The found-animal notice; "Ready from" at least 15 days ahead                                                |
| 7f.6  | Fill it in, 3 photos, tick 18+, Send for review                        | "Sent for review…"; the listing page with "Waiting for review"                                              |
| 7f.7  | After approval, Edit → change the title                                | The back-to-review warning; the button reads "Save and send for review"                                     |
| 7f.8  | Edit → change only Good with cats, Save changes                        | Saved, still live, no photo upload in the network tab                                                       |
| 7f.9  | A listing with an open request: Edit                                   | The lock notice; title, photos, kind, birth date and situation can't change                                 |
| 7f.10 | A reserved listing: Mark as adopted (before / after its ready date)    | Disabled with "can go to a new home from …" / a confirmation, then "found a home on …"                      |
| 7f.11 | Withdraw, then List again                                              | Confirmations; "You withdrew this listing."; List again opens the form filled, photos reused, 18+ unticked  |
| 7f.12 | Delete a listing without requests                                      | Confirmation; back on the list; gone                                                                        |
| 7f.13 | A sixth active listing / a member under 18 / another member's edit URL | "You already have 5 active listings…" / "You must be 18 or older…" / "You can only edit your own listings." |
| 7f.14 | 360, 390, 820, 1280 px; both themes; sr and ru                         | One column; chips wrap; the photo strip scrolls; nothing clipped                                            |

## 7g. Adoption: moderating listings (Community)

Needs BE-1 on the stack, AuthApi restarted after it (role sync), and the admin login.

| #    | Step                                    | Expected                                                                                                     |
| ---- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 7g.1 | Open `/admin/adoption-listings`         | Pending tab, oldest first; each row's flags, lister, city, date; photos load though the listing isn't public |
| 7g.2 | Approve a listing                       | "Listing approved"; the row leaves Pending; the lister is notified; the listing is in the public list        |
| 7g.3 | Decline with "Too short"                | "Write at least 10 characters."; nothing sent                                                                |
| 7g.4 | Decline with a reason, Take down off    | "Listing declined"; the lister sees the reason and can edit and resubmit                                     |
| 7g.5 | Decline an already declined listing     | "Take down" ticked and disabled; the button reads Take down; the listing closes for good                     |
| 7g.6 | Flagged only                            | Open listings with a flag, approved ones included, each with its status; Approve only on Pending/Declined    |
| 7g.7 | Open a listing as admin                 | The Moderation panel: state, flags, Approve / Decline; a taken-down one shows its date and no buttons        |
| 7g.8 | Dashboard, adoption live / dark         | The Adoption listings tile with "{n} new" / no tile                                                          |
| 7g.9 | 390 and 1440 px, both themes, sr and ru | Cards on the phone, rows on the web; the dialog fits; nothing clipped                                        |

## 7i. Adoption: requests and My adoptions (Community)

Needs BE-2 on the stack, AuthApi restarted after it (role sync), and two member logins (the seed's `fedemo_lister` and `fedemo_user`).

| #     | Step                                                                   | Expected                                                                                                                            |
| ----- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 7i.1  | As the requester, Request adoption on an available listing             | The form: city from the profile, three yard chips, no contact chosen, the 18+ box; the consent only once the agreement is published |
| 7i.2  | Send with a phone number in the message                                | Blocked: "Your contact is shared only when the giver accepts…"; nothing sent                                                        |
| 7i.3  | Send a complete request                                                | "Request sent. {giver} will be notified."; the request page opens in place of the form; Back goes to My adoptions                   |
| 7i.4  | The listing again                                                      | "You've asked to adopt {name} · Pending." and View your request                                                                     |
| 7i.5  | As the lister, Community → Adoption / My adoptions → Requests received | The request with its message; the tab count; See requests on the listing opens the same tab narrowed to it, with a ✕ chip           |
| 7i.6  | Accept without choosing a contact, then with the phone                 | "Choose how {requester} can reach you."; then "Request accepted…", the listing Reserved, each side sees the other's contact         |
| 7i.7  | Accept a second request on the reserved listing                        | Accept disabled: "{name} is reserved for another request. Release that request first."                                              |
| 7i.8  | As the requester, open the accepted request                            | The lister's contact with Call or E-mail, "You shared: …", the safety tips, the agreement's handover card under them                |
| 7i.9  | As the lister, Mark as adopted before the ready date / after it        | Disabled with the date / confirm, then the request page shows "{name} found a home with {adopter}" and the giver's card             |
| 7i.10 | As the adopter, the completed request                                  | "You adopted {name}.", the adopter's card, Add {name} to My Pets → Add Pet filled in from the listing, no photos, with the note     |
| 7i.11 | As the lister of a pet listed from My Pets, the completed request      | "{name} is still in your pets." and Remove from My Pets; gone once removed                                                          |
| 7i.12 | Decline with a reason; Release with none                               | The requester's request reads Declined with "Reason: …"; the listing is available again after Release                               |
| 7i.13 | Withdraw a request as the requester                                    | Confirm, "Request withdrawn"; it moves to Closed                                                                                    |
| 7i.14 | A taken-down listing, as its requester and as its lister               | Red banner "Moderators removed this listing…" and no title / blue "Moderators took your listing down…"                              |
| 7i.15 | My Pets → delete a pet with an open listing (adoption live)            | The confirm adds "{name} has an open adoption listing…"                                                                             |
| 7i.16 | Community hub, adoption live, with a waiting request / an accepted one | The card says "{n} new request(s)" / "{n} accepted request(s)" and opens Requests received / Requests sent                          |
| 7i.17 | 360, 390, 820, 1280 px; both themes; sr and ru                         | Chips wrap; two request cards per row from 1024 px; the request page's aside on the web; nothing clipped                            |

## 7j. Adoption: report and block (Community)

Needs BE-5 on the stack (report targets), AuthApi restarted after it, two member logins and the admin login.

| #    | Step                                                                   | Expected                                                                                     |
| ---- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 7j.1 | As a member, a listing → More actions (phone) / the aside (web)        | Report listing, Block {lister}; the notice line at the end; none of it on your own listing   |
| 7j.2 | Report listing with a reason                                           | "Report sent"; the admin's Reports queue has it                                              |
| 7j.3 | Block the lister                                                       | The confirm; then the list, without that lister's animals                                    |
| 7j.4 | A request page and a request card, as each side                        | Report this request ("Report {name}"), the requester also Report listing, Block {other side} |
| 7j.5 | Block from a request                                                   | The open requests between you close; the page / list reloads                                 |
| 7j.6 | A taken-down listing's request / a request moderators closed           | The red banner with Report, which opens the request report                                   |
| 7j.7 | A member who never accepted the guidelines sends a request / a listing | The guidelines first; closing them sends nothing; accepting sends                            |
| 7j.8 | A message the content filter refuses                                   | The server's message under the field; it clears when the field is edited                     |

## 7h. Community moderation: report, block, guidelines (Community)

Needs BE-M1 and BE-M2 on the stack, AuthApi restarted after them, and a member login. Report and Block sit on adoption listings and requests (FE-A7) and on forum topics and replies (FE-F1).

| #    | Step                                                                  | Expected                                                                            |
| ---- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 7h.1 | Settings → Privacy & Security, adoption or the forum live / both dark | "Blocked members" / no row; never on a business login                               |
| 7h.2 | Open Blocked members with no blocks                                   | "You haven't blocked anyone." and the hint                                          |
| 7h.3 | Block a member (from FE-A7 / FE-F1), then open Blocked members        | The member, "Blocked {date}"; Unblock asks, then removes the row                    |
| 7h.4 | Report: send with no reason, then "Something else" without details    | Nothing sent; "To continue: …"                                                      |
| 7h.5 | Report before BE-5 / BE-F1                                            | "This content can't be reported." and the dialog stays open                         |
| 7h.6 | First post by a member who never accepted the guidelines              | The guidelines; Close stops the post; I accept records version 2026-12-01 and posts |
| 7h.7 | `GET /api/community-guidelines` after accepting                       | `acceptedVersion` = the app's version, `mustAccept` false                           |
| 7h.8 | 360 and 1440 px, both themes, sr and ru                               | The dialog and modal fit and scroll; reasons one per row                            |

## 7i. Community moderation: the reports queue (Community)

Needs BE-M2 and a reportable kind (BE-5 for adoption, BE-F1 for the forum), AuthApi restarted, and the admin login.

| #    | Step                                                       | Expected                                                                                         |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 7i.1 | Two members report the same listing; open `/admin/reports` | One case: the listing, both reasons, "2 reports"; Overdue once it has waited past 24 hours       |
| 7i.2 | Show reports                                               | Both reports with reporter, reason, details, date and what they saw                              |
| 7i.3 | Resolve → Hide with "Too short"                            | "Write at least 10 characters."; nothing sent                                                    |
| 7i.4 | Resolve → Hide with a reason                               | "Decision saved"; the case moves to Resolved with who and when; the lister is told               |
| 7i.5 | Resolve → Delete on a cruelty case                         | "Keep photos as evidence" ticked; the listing is taken down; held photos show under Show reports |
| 7i.6 | Dismiss                                                    | A confirmation; the case moves to Dismissed; the content stays                                   |
| 7i.7 | Two admins resolve the same case                           | The second sees "already decided" and the queue reloads                                          |
| 7i.8 | Dashboard and sidebar                                      | The Reports tile with "{n} new" and the sidebar item, in every build                             |
| 7i.9 | 390 and 1440 px, both themes, sr and ru                    | Cards on the phone, rows on the web; the dialog fits and scrolls                                 |

## 7k. The forum (Community)

Needs BE-F1 on the stack with `COMMUNITY_FORUM_WRITES` on (Docker has it), AuthApi restarted, two member logins, a business login and the admin. The forum is live since FE-C5 (2026-12-14). Rows 7k.18–7k.23 are the go-live's: run them at 360, 390, 820, 1280 and 1920 wide, in sr and ru as well as en, on the staging web, and 7k.23 with a public build.

| #     | Step                                                                       | Expected                                                                                                       |
| ----- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 7k.1  | Signed out, open `/community/forum`, pick Health, search "vet"             | Topics of the category, the "doesn't replace a vet" line; the URL keeps `?category=3`; no My topics            |
| 7k.2  | Signed out, New topic                                                      | Login, then the form opens in the chosen category                                                              |
| 7k.3  | Member A posts a topic with two photos                                     | The guidelines first (if never accepted); "Your topic is posted"; the topic page; the first photo on the card  |
| 7k.4  | A topic whose text offers puppies for sale                                 | "Your post will appear once a moderator has checked it."; A sees the grey box; B's list doesn't show it        |
| 7k.5  | Member B replies twice; A opens the forum                                  | One notification "New reply on your topic" (64); the hub card says "1 topic with new replies" → My topics      |
| 7k.6  | A taps the notification                                                    | The topic, newest replies first; "2 new" leaves the card once opened                                           |
| 7k.7  | A edits the topic (title only, then a photo removed)                       | Save stays off until something changes; the photos stay, then lose the one removed                             |
| 7k.8  | B reports a reply and blocks A                                             | "Report reply" sends; after the block A's topics leave B's list, and A sees "can't reply" on B's topics         |
| 7k.9  | A reply with a word the filter refuses                                     | The server's message under the field; it clears when the field is edited                                       |
| 7k.10 | Business login on a topic and on `/community/forum/new`                    | "Posting in the forum needs a personal account." in place of the field and the form                            |
| 7k.11 | Admin opens a reported topic from `/admin/reports`                         | The topic page; no Report or Block for the admin, the moderator's actions instead (7k.14)                       |
| 7k.12 | Delete a reply, then the topic                                             | A confirmation each; the reply goes; the topic page leaves for the list                                        |
| 7k.13 | 360 and 1440 px, both themes, sr and ru                                    | Phone: the reply field docked at the bottom, above the keyboard; web: under the replies (B24); chips fit        |
| 7k.14 | Admin on member A's topic opens the menu (needs BE-F2)                     | Hide, Pin to the top, Lock replies, Remove; no Report or Block; on the admin's own topic only Pin and Lock      |
| 7k.15 | Admin hides it with "Spam", then with a full reason                        | Hide stays off under 10 characters; "Hidden. The author has been told."; A gets 65 with the reason             |
| 7k.16 | Admin taps Show again, Pin, Lock                                           | Visible again; "Pinned to the top of the forum."; the list pins it; B's reply field says the topic is locked    |
| 7k.17 | Admin removes a reply, then the topic, each with a reason                  | The reply goes; the topic page leaves for the list; A gets 65 for each; B, who reported, gets "Report reviewed" |
| 7k.18 | Signed out: the phone tab bar / the web sidebar                            | Community; on the web a Community group with Adoption, Health records and Forum                                  |
| 7k.19 | Community tab, a member with a topic that has new replies                  | A Forum card saying "1 topic with new replies" that opens My topics; a Start a topic quick action                |
| 7k.20 | Forum's write switch off on the VM: Start a topic → Post                   | The API's refusal (`Community_Disabled`) under the form; nothing is posted                                       |
| 7k.21 | With `COMMUNITY_FORUM_WRITES=true`: Start a topic → Post                   | The topic opens; it's on the list for everyone, guests included                                                  |
| 7k.22 | As the admin, after the switch: the welcome topic, then pin it             | Pinned to the top of the list; one starter topic per category (foundations.md §8.2 P3 step 4)                    |
| 7k.23 | A public build with no support address                                     | No Adoption and no Forum anywhere (tab, hub, sidebar, Settings' Blocked members); Health records stays           |

## 7d. The adoption agreement (Community)

Reached from a listing, the request form and the hub's quick action since FE-C3. Until a lawyer-approved version ships (BE-AG3), the API publishes nothing.

| #    | Step                                                      | Expected                                                                                                               |
| ---- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 7d.1 | Signed out, open `/community/adoption/agreement`          | The text in seven sections; "The template is being finalised and will be available here soon."; **no download button** |
| 7d.2 | Reload with `?lang=ru`                                    | Same page (the language only picks the downloads while unpublished); the URL keeps `?lang=ru`                          |
| 7d.3 | Stop the API, reload                                      | The text, no buttons, "We couldn't check…" and Try again; start the API, Try again → the state of 7d.1                 |
| 7d.4 | Back on a cold load                                       | The Community tab                                                                                                      |
| 7d.5 | Once a version is published: each language × PDF and DOCX | Downloads with the version in the footer; web: hover shows the file's address, Ctrl-click opens a new tab (B21)        |
| 7d.6 | 360, 390, 1280, 1920 px, both themes, sr and ru           | Chips wrap, buttons stack on a phone and sit side by side on the web, nothing clipped                                  |

## 8. Cross-cutting

### Currency

Fixed 2026-08-06 (see `HARDCODED_VALUES.md`). Re-test after any pricing change — this is the area
that regresses silently, because a wrong symbol still renders a plausible-looking number.

| #    | Step                                                                                                                                                   | Expected                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| 8.1  | Settings → Currency = RSD                                                                                                                              | Prices read **`100 RSD`** — never a `$` anywhere                                                                |
| 8.2  | Switch to EUR, revisit Home / Search (list **and** map) / ServiceDetail / BookService / Review / MyBookings / PartnerHub / AdminDashboard / Promotions | Amounts convert **and** the symbol follows on every screen (100 RSD → **€0.85**)                                |
| 8.3  | Compare a converted figure against the raw API                                                                                                         | Matches the DTO's `currency` + amount                                                                           |
| 8.4  | Switch language to Srpski / Русский with a Fixed discount active                                                                                       | The offer title shows the amount with its real currency — no `$` leaks in from the translation                  |
| 8.4b | Open Settings → Currency and read the three preview amounts                                                                                            | Each shows the _same money_ in its own currency (1200 RSD ≈ €10.22 ≈ $11.40). Today (K14) all three read "1200" |

Only money converts — ratings, counts, distances and durations must not. The search **map pin** is a
deliberate exception: it shows the bare number (no room in a 40px circle); the card carries the currency.

### Pagination

Lists page 25 rows at a time. Phone-first: the next page loads as you near the bottom, with a
**Load more** button as the manual fallback, and a "Showing X of Y" line so a truncated list is
never silent.

| #    | Step                                               | Expected                                                   |
| ---- | -------------------------------------------------- | ---------------------------------------------------------- |
| 8.P1 | Notifications with >25 rows — scroll to the bottom | Next page appends automatically; "Showing 50 of 60"        |
| 8.P2 | Keep scrolling to the end                          | All rows load, footer disappears, **no duplicate rows**    |
| 8.P3 | Tap **Load more** instead of scrolling             | Same result                                                |
| 8.P4 | Leave and re-enter the screen                      | Resets to page 1                                           |
| 8.P5 | Search → scroll the results list                   | "N services found" and "Showing N of TOTAL" both climb     |
| 8.P6 | Pull-to-refresh mid-way through paging             | Returns to page 1; no rows from the abandoned pages linger |

### Localisation

| #    | Step                                                                                         | Expected                                                                                    |
| ---- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 8.4  | Settings → language en / sr / ru                                                             | UI strings switch                                                                           |
| 8.5  | Trigger a validation error in each language                                                  | Error text localises (backend maps 422 `ErrorMessage` through its resource table)           |
| 8.6  | Register in `sr`                                                                             | Confirmation email arrives in Serbian                                                       |
| 8.6b | Pick a language in Settings, then immediately pick a different one without closing the sheet | Both apply. Today (K13) the sheet stays open after the first pick and the second is ignored |
| 8.6c | Do the same on the **first-run** chooser over the login screen                               | Same — today it also stays up after the first choice                                        |

### Error handling

Per `CLAUDE.md`, **every** API call must surface its failure.

| #   | Step                                         | Expected                                                                                       |
| --- | -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 8.7 | Stop the backend, then open each main screen | Inline error view in the body (icon + message), not a blank screen or a silent console warning |
| 8.8 | Stop the backend, then submit a form         | Toast via `showError` — not `Alert.alert`                                                      |
| 8.9 | Restart the backend and retry                | Recovers without a reload                                                                      |

### Theming & responsive

| #    | Step                             | Expected                                                |
| ---- | -------------------------------- | ------------------------------------------------------- |
| 8.10 | Toggle dark mode on every screen | No unreadable text; no hardcoded light-only backgrounds |
| 8.11 | Resize to mobile width           | No horizontal scroll; no clipped CTAs                   |

---

## 9. Layout pass — the two designs

Run this after any change to a shared component, `ScreenLayout`, the shell, or a screen's body.
The whole risk of two designs from one tree is a change that is right in the one you were looking
at, so **every check here is done at more than one width.**

Resize with Chrome's device toolbar (Ctrl+Shift+M), or just drag the window.

| Width       | What it is                | Expected design                                             |
| ----------- | ------------------------- | ----------------------------------------------------------- |
| 390 × 844   | Phone browser (iPhone 14) | **Mobile** — bottom tab bar, one column, full-screen sheets |
| 820 × 1180  | Tablet portrait           | **Tablet** — collapsed icon rail, two columns               |
| 1280 × 800  | Laptop                    | **Desktop** — full sidebar + top bar                        |
| 1920 × 1080 | Monitor                   | **Desktop**, content capped and centred, not stretched      |

### 9a. The shell

| #   | Step                                           | Expected                                                                                                                         |
| --- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 9.1 | Sign in at 1280px                              | Sidebar left, top bar above the content. **No bottom tab bar anywhere**                                                          |
| 9.2 | Narrow the window past 768px without reloading | Switches to the mobile design live — bottom bar appears, sidebar goes. No crash, no blank frame                                  |
| 9.3 | Widen it back past 1024px                      | Switches back. Scroll position and any open modal survive                                                                        |
| 9.4 | Click every sidebar link                       | Each navigates; the active item is highlighted; **none is a dead link** (a tab route addressed wrongly no-ops silently — see B1) |
| 9.5 | As a plain user                                | No Partner and no Admin group, and no empty group headings left behind                                                           |
| 9.6 | As a partner, then as an admin                 | The matching group appears, and only that one                                                                                    |
| 9.7 | Top bar: bell, messages, account menu          | Badges match the counts; the menu opens, closes on outside click, and Account/Settings/Logout all work                           |
| 9.8 | Any screen at 1280px                           | Exactly **one** notification bell on the page (the top bar's) — see B3                                                           |
| 9.9 | Sign out                                       | Auth screens render full-page with **no** sidebar or top bar at any width                                                        |

### 9b. Per screen

For each screen the change touched, at 390 and at 1440:

| #     | Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9.10  | Does it **use** the width, or is it a stretched phone screen with 1000px of empty space?                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 9.10b | **Form screens have a max-width container.** At 1440 no single-line input should span the whole content area — check Settings (the Dark Mode switch ends up ~1380px from its label) and the partner application (a ZIP field over 1000px wide)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 9.11  | Card lists are a grid on the web design, not a single column of full-width rows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 9.12  | No horizontal scrollbar on the page body — the reliable sign of an unconstrained width                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 9.13  | Text lines stay under ~90 characters — the `width` prop caps the column                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 9.14  | Modals are centred dialogs on the web design, full-screen sheets on the phone one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 9.14b | **A modal's primary action is inside the viewport at 1440x900.** Open the address picker (Partner application → Street Address, AdminAddPartner, BookService pickup/drop-off) and confirm "Confirm location" is reachable without scrolling the page behind it. **Measure this in a VISIBLE tab**: react-native-web animates the sheet in with a 250ms CSS slide, and a browser pauses animations in a hidden or backgrounded tab — the sheet then sits frozen at its start frame, `translateY(viewportHeight)`, and every automated measurement reads the footer as ~1750px down a 900px window. That is the harness, not the app. Confirm with `document.hidden` and `el.getAnimations()[0].currentTime` before filing anything |
| 9.14c | **Take the map away** (block `tile.openstreetmap.org` in devtools) and reopen the picker. Every field the map fills must still be typeable by hand — the map is a convenience, never the only way in. Today Street Address has no text input when a map handler is wired, and the sheet's "Search address or place" (Nominatim) must still find it                                                                                                                                                                                                                                                                                                                                                                                          |
| 9.15  | The primary CTA is reachable without hunting: pinned on mobile, in the flow or in a sticky aside on web                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 9.16  | Hover states on everything clickable, and a visible focus ring when tabbing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 9.16b | **Type into a form and press Enter**: focus moves to the next field, and from the last field the form submits (running the same validation the button does). In a description/notes box Enter starts a new line instead                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 9.17  | Both themes — switch to dark at 1920px, where a missed background shows most                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

### 9c. Navigation and URLs

| #     | Step                                                                                                           | Expected                                                                                                                                                                                                                                                                  |
| ----- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9.18  | Navigate 3 screens deep, press **browser Back**                                                                | Goes back one screen, not out of the app (B2)                                                                                                                                                                                                                             |
| 9.18b | Click several **sidebar** destinations in a row (Notifications → Messages → Settings), then look at the header | No "Back" above the title on any of them — they are top-level on this design. The root stack also stays two deep: the sidebar RESETS to `[MainTabs, route]` rather than pushing, which is what stopped "back" pointing at whichever nav item you happened to visit before |
| 9.18c | From one of those, open something nested (Settings → Change Password; a service from Search)                   | Back IS shown, and returns to the screen above                                                                                                                                                                                                                            |
| 9.18d | Same screens at 390px                                                                                          | Back is shown on all of them — the phone design has no sidebar, so each is pushed from Profile and Back is the only way out                                                                                                                                               |
| 9.19  | Reload on `/services/12` and `/bookings/7`                                                                     | The page rebuilds from the id, signed-in state intact (B15)                                                                                                                                                                                                               |
| 9.20  | Deep-link to a screen `linking.ts` does **not** map, then reload                                               | Lands on Home rather than crashing — by design                                                                                                                                                                                                                            |
| 9.21  | Read the **browser tab title** on a few screens                                                                | A human title. Today it is the raw route name — `MyPets`, `BookService`, `AdminNewRequests`, `MainTabs` — which is what lands in tabs, bookmarks and history                                                                                                              |
| 9.22  | Fill half a form, then drag the window across the 768px breakpoint                                             | Entered values survive. Today the design switch remounts the screen and clears them                                                                                                                                                                                       |

### 9d. Native must be unchanged

**The most important check here.** The mobile design is the shipped product and this work touches
its root layout component. Run §§1–8 on a real Android device and confirm nothing moved: header
spacing, safe areas, the keyboard shrinking the body, tab switches still instant.

---

## Reporting

- **A backend fault** (wrong data, 4xx/5xx, an authorization hole) → add it to `BACKEND_GAPS.md`
  and, if it is API-assertable, add a `Check`/`Gap` to the backend suite so it is caught next time.
- **Fake or placeholder data on screen** → `HARDCODED_VALUES.md`.
- **A front-end defect** → fix it, or add a row to _Known-broken_ above with the cause, so the next
  tester does not re-file it.
