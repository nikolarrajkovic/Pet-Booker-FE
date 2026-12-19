# Loading screens and server state

> Moved out of `CLAUDE.md` on 2026-12-19 (backend review 2026-12-16, T26), as it stood then.
> `CLAUDE.md` keeps the rules that bite and points here; this page keeps the detail, the reasons
> and the dated history. Keep it true when you change the code it describes.

## Screens fetched when first opened (web bundle)


`App.tsx` declares the admin screens, the partner screens (Partner Hub, schedule, services, requests, promotions, time off, and becoming a partner) and the Community area (the tab, adoption, the forum, giving, blocked users) with `lazyScreen(() => import('./screens/…'))` (`navigation/lazyScreen.tsx`), not static imports (review 2026-12-16, T21). The web export cuts each into its own file, fetched on first open behind the `PetLoader`; a file that is gone after a deploy reloads the page once. `import()` must be written at the call site, where the bundler cuts. On a phone everything is in the app as before. `__tests__/lazyBundle.test.tsx` fails when one of those areas is imported statically again. The entry file went from 5.27 MB to 3.72 MB (all up-front scripts 3.86 MB; 1.25 → 0.99 MB gzipped).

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
  spinner. Refreshes on focus (when stale), on app foreground, and on invalidation. **Only the
  screen in front refreshes at once** (review 2026-12-16, T21): a reader whose screen isn't focused
  leaves the entry marked stale on an invalidation or an app return and refreshes when it is shown
  (`usePagedList` remembers the change the same way); a reader outside any screen counts as in
  front. A write used to refetch every mounted reader, the tabs and stack screens behind included.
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
