import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { AppState, AppStateStatus } from 'react-native';
import type { PagedResult } from '../services/http';
import { getErrorMessage } from '../services/http';
import { DEFAULT_TTL_MS, subscribeResource } from '../services/cache';
import { useScreenFocus } from './useScreenFocus';

/**
 * Owns "a list that pages" — the accumulated rows, which page comes next, and the two distinct
 * loading states a paged list needs (first load vs appending).
 *
 * Every list in the app used to render page 1 and stop, so anything past the first 20–50 rows was
 * silently invisible; raising `PerPage` masked it until the API capped that at 200. This is the
 * shared behaviour so each screen doesn't re-derive it (and get the races wrong).
 *
 * Two hazards it handles, both of which produce duplicated or vanishing rows if you don't:
 *  - **Stale responses.** A reload triggered while a `loadMore` is in flight must win. Each run
 *    carries a generation token; a response from an older generation is dropped.
 *  - **Double-firing `loadMore`.** A button double-tap (or two scroll events) must not append the
 *    same page twice, so appends are gated on a ref, not on React state.
 *  - **A redundant `reload`.** The hook loads page 1 itself on mount, so a screen that also
 *    reloads on focus asks for it twice on the first focus. `reload` defers to a first-page load
 *    already in flight instead of superseding it, which is why consumers can call it freely.
 */
/**
 * Shortest time the "loading more" footer spinner stays on screen.
 *
 * A fast page answers in well under 100ms, and a spinner that appears and vanishes inside one or
 * two frames reads as a flicker rather than as progress — the reader sees something twitch at the
 * bottom of the list and cannot tell what happened. Holding it briefly makes the append legible:
 * the spinner turns, then the rows arrive.
 *
 * It is a floor, never an addition — a page that takes longer than this is not delayed at all, so
 * this costs nothing on a slow connection or a full database, which is where the wait is real.
 */
const APPEND_SPINNER_MIN_MS = 500;

/**
 * How many already-loaded pages a background refresh will re-fetch.
 *
 * A quiet refresh has to replace the rows the reader can actually see, so it re-requests the
 * pages they already pulled in — refreshing only page 1 would silently truncate a list someone
 * had scrolled through. Past this depth the cost stops being worth it (one request per page,
 * every time the screen regains focus), so a deeply-paged list keeps what it has until the
 * reader reloads it themselves. `isStale` is exposed so a screen can offer that.
 */
const MAX_QUIET_REFRESH_PAGES = 3;

export interface PagedListState<T> {
  items: T[];
  /**
   * First page is loading (show a spinner instead of the list). True from the very render in
   * which the query changes, not only once the new request has started: the rows held until then
   * answer the previous query.
   */
  isLoading: boolean;
  /** A further page is loading (keep the list, show a footer spinner). */
  isLoadingMore: boolean;
  /**
   * The rows on screen are being refreshed in place. Deliberately distinct from `isLoading`:
   * nothing should be swapped for a spinner, because the reader is already looking at the list.
   */
  isRefreshing: boolean;
  /**
   * The list is known to be behind the server and too deeply paged to refresh automatically —
   * see `MAX_QUIET_REFRESH_PAGES`. A screen can surface this as a "show new results" affordance;
   * `reload()` clears it.
   */
  isStale: boolean;
  error: string | null;
  /** Total rows matching the query across all pages — for "showing X of Y". */
  totalItems: number;
  hasMore: boolean;
  /** Appends the next page. No-op while loading or when the list is complete. */
  loadMore: () => void;
  /** Re-fetches from page 1, discarding what's loaded. */
  reload: () => void;
  /** Replaces the accumulated rows in place (e.g. after an optimistic update). */
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
}

/**
 * @param fetchPage Fetches one 1-based page. Must be stable — wrap it in `useCallback` with the
 *   query's own dependencies, since a change to it triggers a reload from page 1.
 * @param options.enabled When false, nothing is fetched and the list reports an empty, settled
 *   state — for a screen whose query isn't ready yet (no user id, no provider id).
 * @param options.errorFallback Message used when the failure carries none.
 * @param options.resource The cache resource these rows come from (`'services'`, `'app-notifications'`).
 *   Supplying it is what keeps the list current: it refreshes its rows in place when the screen
 *   regains focus with stale data, when the app returns from the background, and when any write
 *   anywhere invalidates that resource. Without it the list behaves as it always did — loaded
 *   once, then frozen for as long as the screen stays mounted, which on a tab is forever.
 * @param options.ttlMs How long loaded rows count as fresh on a refocus.
 */
export function usePagedList<T>(
  fetchPage: (page: number) => Promise<PagedResult<T>>,
  options?: { enabled?: boolean; errorFallback?: string; resource?: string; ttlMs?: number }
): PagedListState<T> {
  const enabled = options?.enabled ?? true;
  const errorFallback = options?.errorFallback ?? 'Failed to load.';
  const resource = options?.resource;
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;

  const [items, setItems] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isStale, setIsStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  /** When the rows currently held were fetched — decides whether a refocus needs to refresh. */
  const loadedAt = useRef(0);
  /**
   * The query (`fetchPage`) whose first page produced the rows held, or whose failure produced
   * the error. A new query's load only starts in the effect after the render that changed it, so
   * for that render — and on a debounced or navigated change, for as long as it takes to settle —
   * the old query's rows would be shown as the answer to the new one. On Search, tapping a type
   * on Home showed the previous search's results until the new ones arrived.
   */
  const [rowsFor, setRowsFor] = useState<typeof fetchPage | null>(null);

  // Next page to request, and the generation this hook is on. Refs, not state: both are read
  // inside async callbacks that must see the current value, not the one captured at render.
  const nextPage = useRef(1);
  const generation = useRef(0);
  // What is in flight, not merely whether something is. `reload` has to tell a first-page load
  // (which it can defer to) from an append (which it must supersede) — and, crucially, which
  // *query* is loading: deferring to a load for a query the caller has since changed would leave
  // the old rows on screen and never fetch the new ones.
  const inFlight = useRef<{ mode: 'replace' | 'append'; query: typeof fetchPage } | null>(null);

  const run = useCallback(
    async (page: number, mode: 'replace' | 'append') => {
      if (inFlight.current) return;
      inFlight.current = { mode, query: fetchPage };
      const gen = generation.current;
      const startedAt = Date.now();

      if (mode === 'replace') {
        setIsLoading(true);
        setError(null);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const result = await fetchPage(page);
        // A newer reload started while this was in flight — its result is the truth, not ours.
        if (gen !== generation.current) return;

        // The rows are held back with the spinner rather than landing under it, so the two swap
        // in one step: the footer turns, then the page appears. Applying them immediately and
        // only lingering the flag would leave a spinner running beneath rows already on screen,
        // which says the opposite of what is happening.
        if (mode === 'append') {
          const elapsed = Date.now() - startedAt;
          if (elapsed < APPEND_SPINNER_MIN_MS) {
            await new Promise((resolve) => setTimeout(resolve, APPEND_SPINNER_MIN_MS - elapsed));
          }
          // A reload can start during that pause, and it owns the list now.
          if (gen !== generation.current) return;
        }

        setItems((prev) => (mode === 'append' ? [...prev, ...result.items] : result.items));
        if (mode === 'replace') setRowsFor(() => fetchPage);
        setTotalItems(result.totalItems);
        setHasMore(result.hasMore);
        nextPage.current = result.currentPage + 1;
        loadedAt.current = Date.now();
        setIsStale(false);
      } catch (e) {
        if (gen !== generation.current) return;
        // An append that fails leaves the rows already on screen alone — only the first page
        // replaces the list with an error state.
        setError(getErrorMessage(e, errorFallback));
        if (mode === 'replace') {
          setItems([]);
          setRowsFor(() => fetchPage);
        }
      } finally {
        // Only the current generation owns the loading flags and the in-flight slot. A run that
        // has been superseded must not clear either — doing so used to hand `loadMore` a green
        // light while the reload that replaced it was still fetching page 1.
        if (gen === generation.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
          inFlight.current = null;
        }
      }
    },
    [fetchPage, errorFallback]
  );

  const reload = useCallback(() => {
    // A first-page load for THIS SAME query is already running — let it stand. This is the mount
    // load meeting a screen that also reloads on focus: both fire on the very first focus, and
    // superseding here fetched page 1 twice and threw the first response away.
    //
    // The query check is what keeps that safe. `fetchPage`'s identity IS the query (callers
    // memoize it on the filters), so a changed filter, a new rail or an id that just arrived
    // gives a different function — and must supersede, not be skipped. A *disabled* reload
    // supersedes too: it has to invalidate the load and clear the rows.
    if (enabled && inFlight.current?.mode === 'replace' && inFlight.current.query === fetchPage) {
      return;
    }
    // Bumping the generation invalidates anything in flight, so a slow page-3 response can't
    // append onto a freshly reloaded page 1.
    generation.current += 1;
    inFlight.current = null;
    nextPage.current = 1;
    setIsStale(false);
    if (!enabled) {
      setItems([]);
      setTotalItems(0);
      setHasMore(false);
      setError(null);
      setIsLoading(false);
      return;
    }
    void run(1, 'replace');
  }, [enabled, run, fetchPage]);

  const loadMore = useCallback(() => {
    if (!enabled || isLoading || isLoadingMore || !hasMore) return;
    void run(nextPage.current, 'append');
  }, [enabled, isLoading, isLoadingMore, hasMore, run]);

  /**
   * Replaces the rows on screen with current ones, without ever showing a spinner in their place.
   *
   * It re-requests the pages already loaded and swaps them in as one batch, so a reader who had
   * paged twice keeps both pages — and keeps their scroll position, since the row count does not
   * collapse under them. A failure leaves the existing rows exactly as they are: they are what
   * the reader is looking at, and a background refresh has no standing to replace them with an
   * error.
   */
  const refreshQuietly = useCallback(async () => {
    const pagesLoaded = nextPage.current - 1;
    if (!enabled || inFlight.current || pagesLoaded < 1) return;
    if (pagesLoaded > MAX_QUIET_REFRESH_PAGES) {
      setIsStale(true);
      return;
    }

    generation.current += 1;
    const gen = generation.current;
    inFlight.current = { mode: 'replace', query: fetchPage };
    setIsRefreshing(true);

    try {
      const refreshed: T[] = [];
      let last: PagedResult<T> | null = null;
      for (let page = 1; page <= pagesLoaded; page++) {
        const result = await fetchPage(page);
        if (gen !== generation.current) return;
        refreshed.push(...result.items);
        last = result;
        if (!result.hasMore) break;
      }
      if (!last || gen !== generation.current) return;
      setItems(refreshed);
      setTotalItems(last.totalItems);
      setHasMore(last.hasMore);
      nextPage.current = last.currentPage + 1;
      loadedAt.current = Date.now();
      setIsStale(false);
      setError(null);
    } catch {
      // Deliberately silent — see the doc comment.
    } finally {
      if (gen === generation.current) {
        inFlight.current = null;
        setIsRefreshing(false);
      }
    }
  }, [enabled, fetchPage]);

  // Only the screen in front refreshes at once (review 2026-12-16, T21): a list behind another
  // screen notes that its resource changed and refreshes when it is shown. A write used to refetch
  // every mounted list of the resource, the tabs and stack screens behind included. A list outside
  // any screen counts as in front.
  const navigation = useContext(NavigationContext);
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const inFront = () => navigationRef.current?.isFocused?.() ?? true;
  const changedWhileAway = useRef(false);

  const refreshIfStale = useCallback(() => {
    // No resource declared = this list did not opt in, and keeps its original load-once behaviour.
    if (!resource || !enabled || loadedAt.current === 0) return;
    if (changedWhileAway.current || Date.now() - loadedAt.current > ttlMs) {
      changedWhileAway.current = false;
      void refreshQuietly();
    }
  }, [resource, enabled, refreshQuietly, ttlMs]);

  useEffect(() => {
    reload();
  }, [reload]);

  // Coming back to this screen. The list stays mounted while you are away (React Navigation does
  // not unmount it), so without this a tab's list is fetched once per sign-in and never again.
  useScreenFocus(refreshIfStale);

  // Returning to the app. The other side of a booking acts while this one sits backgrounded.
  useEffect(() => {
    if (!resource) return;
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      if (status === 'active' && inFront()) refreshIfStale();
    });
    return () => subscription.remove();
  }, [resource, refreshIfStale]);

  // A write — here or on any other screen — changed this resource. Unlike the two triggers above
  // this does not wait for the TTL: something is known to have changed, right now.
  useEffect(() => {
    if (!resource) return;
    return subscribeResource(resource, () => {
      if (inFront()) void refreshQuietly();
      else changedWhileAway.current = true;
    });
  }, [resource, refreshQuietly]);

  return {
    items,
    isLoading: isLoading || (enabled && rowsFor !== fetchPage),
    isLoadingMore,
    isRefreshing,
    isStale,
    error,
    totalItems,
    hasMore,
    loadMore,
    reload,
    setItems,
  };
}
