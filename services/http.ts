import { invalidate, resourceForPath } from './cache';

// Callback invoked when a token refresh fails and the session must end.
// Registered by AuthContext on mount so http.ts never imports from context directly.
let _onSessionExpired: (() => void) | null = null;

export function registerSessionExpiredHandler(handler: () => void): void {
  _onSessionExpired = handler;
}

/** Tells AuthContext the session is over (services/session.ts calls this when a refresh is refused). */
export function notifySessionExpired(): void {
  _onSessionExpired?.();
}

// Active UI language, sent as the Accept-Language header on EVERY request so the
// backend localizes what it produces (validation messages, notifications, emails).
// Registered by LocaleContext on load/change — same pattern as the session handler,
// so http.ts never imports from context directly. English is the safety default.
let _apiLanguage = 'en';

export function registerApiLanguage(lang: string): void {
  _apiLanguage = lang;
}

/** Accept-Language value: active language first, English as explicit fallback. */
function acceptLanguageHeader(): string {
  return _apiLanguage === 'en' ? 'en' : `${_apiLanguage},en;q=0.8`;
}

/**
 * Returns the API base URL from the environment, with any trailing slash removed.
 * Single source of truth — every service builds its URLs from this.
 */
export function getApiBaseUrl(): string {
  const baseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!baseUrl) {
    throw new Error('EXPO_PUBLIC_API_BASE_URL is not set.');
  }
  return baseUrl.replace(/\/$/, '');
}

// The API prefixes a property path with its binding wrapper (`Request.Phone`).
// That first segment names the DTO, not a field the user filled in — drop it.
const BINDING_PREFIXES = new Set(['request', 'command', 'query', 'model', 'dto', 'body', '$']);

/**
 * Turns a server property path into something a user can read:
 * `Request.Phone` → "Phone", `Request.Photos[0].Url` → "Photos #1 Url".
 */
export function humanizeFieldName(propertyName: string): string {
  return propertyName
    .split('.')
    .filter((segment, i) => !(i === 0 && BINDING_PREFIXES.has(segment.toLowerCase())))
    .map((segment) =>
      segment
        .replace(/\[(\d+)\]/g, (_, index: string) => ` #${Number(index) + 1}`)
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // phoneNumber → phone Number
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2') // ZIPCode → ZIP Code
        .trim()
    )
    .filter(Boolean)
    .join(' ')
    .trim();
}

/** Lowercased, punctuation-free, space-padded — for whole-word containment tests. */
function wordsOf(value: string): string {
  return ` ${value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

/**
 * Prefixes a validation message with its field label, but only when the message
 * does not already name the field. The backend writes most rules in prose
 * ("Phone must start with +381…"), so blindly prefixing produced "Phone: Phone
 * must start with…"; terse ones ("must not be empty") need the label to mean
 * anything at all.
 */
function labelledMessage(field: string | undefined, message: string): string {
  const msg = message.trim();
  const label = field ? humanizeFieldName(field) : '';
  if (!label) return msg;
  return wordsOf(msg).includes(wordsOf(label)) ? msg : `${label}: ${msg}`;
}

/** One line per rule (de-duplicated) — readable in a toast, alert or inline view. */
function formatValidationEntries(
  entries: { field?: string; message: string }[],
  fallback: string
): string {
  const lines = Array.from(
    new Set(entries.map((e) => labelledMessage(e.field, e.message)).filter(Boolean))
  );
  return lines.length ? lines.join('\n') : fallback;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * A failed request.
 *
 * `status` is the HTTP status the server answered with, or **0 when the request never reached it**
 * — device offline, server down, DNS/TLS failure, or a CORS block. That distinction is the whole
 * point of the type: without it a screen cannot tell "the server said no" from "we never got to
 * ask", and the honest-looking guess is always the wrong one. A login form that reports a CORS
 * outage as "invalid credentials" sends the user off to reset a password that was fine.
 */
/**
 * One failed rule of a 422 (`details[]` in the error body): which field (`propertyName`, e.g.
 * `Request.Description`), the rule's code and its message in the request's language.
 */
export type ApiErrorDetail = { field?: string; code?: string; message: string };

export class ApiError extends Error {
  readonly status: number;
  /**
   * The server's stable error code (`code` in the error body), when it sends one — the same in
   * every language, so a screen can act on it (e.g. `Auth_EmailNotConfirmed`) instead of matching
   * translated text.
   */
  readonly code?: string;
  /**
   * The per-rule codes of a 422 (`details[].errorCode`). Most are FluentValidation's generic ones;
   * a rule a screen must react to carries its own (e.g. `ServiceProvider_NameTaken`).
   */
  readonly codes: string[];
  /**
   * The failed rules of a 422, each with its field, so a form can put a message under the field it
   * names (`fieldOf`). Empty for every other error.
   */
  readonly details: ApiErrorDetail[];

  constructor(
    message: string,
    status: number,
    code?: string,
    codes: string[] = [],
    details: ApiErrorDetail[] = []
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code ?? undefined;
    this.codes = codes;
    this.details = details;
  }

  /**
   * The form field a rule's `propertyName` names: its last segment, first letter lowered
   * (`Request.Description` → `description`, `Photos[2].FileUploadId` → `fileUploadId`).
   */
  static fieldOf(detail: ApiErrorDetail): string | undefined {
    const last = detail.field
      ?.split('.')
      .pop()
      ?.replace(/\[\d+\]$/, '');
    return last ? last.charAt(0).toLowerCase() + last.slice(1) : undefined;
  }

  /** True when the server named `code`, either as the error's code or as one rule's. */
  hasCode(code: string): boolean {
    return this.code === code || this.codes.includes(code);
  }

  /** The request never got an answer, so nothing is known about what was sent. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

/** Narrowing helper for `catch (e: unknown)` blocks. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.isNetworkError;
}

/** The HTTP status behind a failure, or `null` if the request never reached the server. */
export function statusOf(error: unknown): number | null {
  if (error instanceof ApiError) return error.isNetworkError ? null : error.status;
  return null;
}

/**
 * Extracts a human-readable error message from a failed Response body.
 * Resolution order:
 *   1. FluentValidation envelope — `{ error, details: [{ propertyName, errorMessage }] }`
 *   2. ASP.NET ModelState errors — `{ errors: { Field: ["msg"] } }`
 *   3. `{ message }` → `{ detail }` → `{ title }` → `{ error }`
 *   4. Raw text (only if it does not look like a JSON/HTML blob)
 *   5. The provided fallback
 *
 * Both validation shapes render one rule per line, with the field label added
 * only where the message doesn't already name it. A JSON body we can't read is
 * never shown to the user — the caller's fallback is, since a raw `{"error":…}`
 * blob on screen is worse than a plain "Couldn't save your profile."
 *
 * @param response - The failed fetch Response (its body is consumed here)
 * @param fallback - Message to use when nothing better can be extracted
 * @param context  - Optional tag for the dev console error log (e.g. "createPet")
 */
export async function parseApiError(
  response: Response,
  fallback: string,
  context?: string
): Promise<string> {
  const text = await response.text();

  if (context && __DEV__) {
    console.error(`[${context}] error`, response.status, text);
  }

  const parsed = safeJsonParse(text);

  if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();

  if (parsed && typeof parsed === 'object') {
    const json = parsed as Record<string, unknown>;

    // 1. { error: "Validation failed.", details: [{ propertyName, errorMessage, errorCode }] }
    if (Array.isArray(json.details)) {
      const entries = json.details
        .map((detail) => {
          if (typeof detail === 'string') return { message: detail };
          const d = (detail ?? {}) as Record<string, unknown>;
          const message = d.errorMessage ?? d.message ?? d.description;
          const field = d.propertyName ?? d.property ?? d.field;
          return {
            field: typeof field === 'string' ? field : undefined,
            message: typeof message === 'string' ? message : '',
          };
        })
        .filter((e) => e.message.trim());
      if (entries.length) return formatValidationEntries(entries, fallback);
    }

    // 2. { errors: { "Request.Phone": ["msg"] } }
    if (json.errors && typeof json.errors === 'object' && !Array.isArray(json.errors)) {
      const entries = Object.entries(json.errors as Record<string, unknown>).flatMap(
        ([field, msgs]) =>
          (Array.isArray(msgs) ? msgs : [msgs])
            .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
            .map((message) => ({ field, message }))
      );
      if (entries.length) return formatValidationEntries(entries, fallback);
    }

    // 3. Single-message shapes.
    for (const key of ['message', 'detail', 'details', 'title', 'error']) {
      const value = json[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }

    return fallback;
  }

  // Not JSON — use the raw text only if it looks human-readable
  const trimmed = text.trim();
  return trimmed && !/^[{[<]/.test(trimmed) ? trimmed : fallback;
}

/**
 * Normalizes an unknown thrown value (from a `catch` block) into a
 * human-readable string suitable for display in a toast / inline error.
 *
 * Service functions already throw `Error` instances carrying a message from
 * `parseApiError`, so the common path is `error.message`. This also tolerates
 * raw strings and falls back to a generic message for anything else.
 *
 * Usage:
 * ```ts
 * try { await createPet(input); }
 * catch (e) { showError(getErrorMessage(e)); }
 * ```
 */
export function getErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

/**
 * Extracts the items array from a paginated or plain API list response.
 * Handles: plain array, `{ items }`, `{ data }`, `{ results }`, `{ value }`
 */
export function extractPageItems<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  const obj = raw as Record<string, unknown>;
  for (const key of ['items', 'data', 'results', 'value']) {
    if (Array.isArray(obj?.[key])) return obj[key] as T[];
  }
  return [];
}

/**
 * One page of a list endpoint, with the counts needed to page through the rest.
 *
 * Mirrors the backend's `PaginationWrapper`. `extractPageItems` above throws this metadata away,
 * which is why every list in the app used to stop at its first page with no way to reach the
 * rest — and why raising `PerPage` looked like a fix. **The API caps `PerPage` at 200** (verified
 * live 2026-08-10: `PerPage=500` comes back `itemsPerPage: 200`), and `Paginate=false` only drops
 * the wrapper — it still returns at most one 200-row page, and a non-positive `Page`/`PerPage` is
 * normalised rather than rejected. So paging is the only way to see a long list.
 */
export interface PagedResult<T> {
  items: T[];
  /** Total rows matching the query, across all pages. */
  totalItems: number;
  totalPages: number;
  /** 1-based. */
  currentPage: number;
  itemsPerPage: number;
  /** Whether another page exists after `currentPage`. */
  hasMore: boolean;
}

/**
 * Reads a list response as a page. Tolerates an endpoint that returns a bare array (or one whose
 * wrapper is missing counts) by reporting a single complete page — so a caller can page uniformly
 * without knowing which shape it is getting.
 */
export function extractPage<T>(raw: unknown): PagedResult<T> {
  const items = extractPageItems<T>(raw);
  const obj = (Array.isArray(raw) ? {} : (raw as Record<string, unknown>)) ?? {};

  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  const currentPage = num(obj.currentPage, 1);
  const itemsPerPage = num(obj.itemsPerPage, items.length);
  const totalItems = num(obj.totalItems, items.length);
  // Derive rather than trust: a wrapper missing totalPages still pages correctly.
  const totalPages = num(
    obj.totalPages,
    itemsPerPage > 0 ? Math.ceil(totalItems / itemsPerPage) : 1
  );

  return {
    items,
    totalItems,
    totalPages,
    currentPage,
    itemsPerPage,
    hasMore: currentPage < totalPages,
  };
}

/**
 * How long a request may take before it is given up as a network failure (status 0). No request
 * had a limit: a server that accepted the connection and never answered left a screen spinning
 * for good, and a stalled token refresh froze every call behind it (backend review 2026-12-16,
 * T16). An upload sends the file first, so it gets longer.
 */
export const REQUEST_TIMEOUT_MS = 20_000;
export const UPLOAD_TIMEOUT_MS = 120_000;

/**
 * Whether the UI believes someone is signed in, registered by `AuthContext`. `apiAuthFetch` asks
 * it when no tokens are left, so a signed-in screen whose session vanished (cleared in another
 * tab, or by storage) ends the session instead of quietly calling the API as a guest.
 */
let signedInProbe: (() => boolean) | null = null;

export function registerSignedInProbe(probe: () => boolean): void {
  signedInProbe = probe;
}

export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  if (__DEV__) {
    console.log('[API Request]', init?.method ?? 'GET', url, init?.body ?? '');
  }

  // Attach the active UI language so backend-produced text (validation messages,
  // notifications, emails) comes back localized. Callers can still override.
  const headers: Record<string, string> = {
    'Accept-Language': acceptLanguageHeader(),
    ...(init?.headers as Record<string, string>),
  };

  // `fetch` rejects only when the exchange never completed — offline, server down, DNS/TLS
  // failure, or the browser refusing a cross-origin response. It throws a bare TypeError
  // ("Failed to fetch" / "Network request failed") that carries no status, so callers used to
  // see it as indistinguishable from a 401. Tag it as status 0 here, once, rather than asking
  // every screen to sniff the message text.
  //
  // A request that takes longer than its limit is aborted and reported the same way: to the user
  // it is the same thing, the server did not answer. A caller's own abort is passed through.
  const timeoutMs = init?.body instanceof FormData ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const callerSignal = init?.signal ?? undefined;
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) controller.abort(callerSignal.reason);
  else callerSignal?.addEventListener('abort', onCallerAbort);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, signal: controller.signal });
  } catch (error) {
    if (callerSignal?.aborted && !timedOut) throw error;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  // Cloned only for the dev log: an unread clone still tees the body and holds it in memory.
  if (__DEV__) {
    response
      .clone()
      .text()
      .then((body) => {
        console.log('[API Response]', response.status, url, body);
      })
      .catch(() => {});
  }

  return response;
}

/**
 * A token older than this that gets a 401 or a 403 is renewed once and the request retried: the
 * groups it carries may be behind the server's (an application approved since it was issued). A
 * younger one is not: the answer is a plain "not allowed", and a renewal per refusal would spend
 * refresh tokens for nothing. The backend answers a signed-in caller who isn't allowed with 403
 * since review 2026-12-16's T24, and did with 401 before, so both renew.
 */
const STALE_TOKEN_AGE_MS = 60 * 1000;

/**
 * Authenticated fetch — automatically reads the stored access token and
 * attaches it as a Bearer Authorization header.  Works the same way as an
 * Angular HTTP interceptor: callers never have to touch the token manually.
 *
 * Renewal goes through `services/session.ts` — one refresh shared by every caller (and tab), and
 * the session ends only when the server refuses the refresh token, never on a network error.
 */
export async function apiAuthFetch(url: string, init?: RequestInit): Promise<Response> {
  // Required lazily: session.ts → auth.ts → this module, so a static import would be a cycle.
  // (A dynamic import() would also do, but Jest cannot run one.)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const session: typeof import('./session') = require('./session');

  // Do not set Content-Type for FormData — the runtime must set it automatically
  // so that the multipart boundary is included correctly.
  const isFormData = init?.body instanceof FormData;

  const send = (bearer: string | null) =>
    apiFetch(url, {
      ...init,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        Accept: 'application/json',
        ...(init?.headers as Record<string, string>),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
    });

  // A guest browsing (app review G7) has no session at all: the request goes without a token.
  // The catalogue answers it; anything that needs an account answers 401 as usual — without
  // "ending a session" (and showing "Session expired") for someone who never signed in.
  if (!(await session.hasSession())) {
    // No tokens, yet the UI shows someone signed in: their session is gone. Calling as a guest
    // answered their own screens with 401s and empty lists while they still looked signed in
    // (backend review 2026-12-16, T16). End it, as a refused refresh does.
    if (signedInProbe?.()) {
      notifySessionExpired();
      throw new session.SessionEndedError();
    }
    return send(null);
  }

  // Throws SessionEndedError (and has already signed the user out) when the session is over.
  const token = await session.getValidAccessToken();

  const response = await send(token);
  const refused = response.status === 401 || response.status === 403;
  if (!refused || session.tokenAgeMs(token) < STALE_TOKEN_AGE_MS) {
    return response;
  }

  // Possibly a token issued before a permission change — renew once and try again.
  let renewed: string;
  try {
    renewed = await session.refreshSession({ force: true, staleToken: token });
  } catch {
    return response;
  }
  return send(renewed);
}

// ─────────────────────────────────────────────────────────────────────────────
// Request helpers
//
// Every service function used to repeat the same six steps by hand: build the
// URL from `getApiBaseUrl()`, assemble a query string, call `apiAuthFetch`,
// check `response.ok`, throw `parseApiError(...)`, then unwrap the body. That
// boilerplate was ~90 copies of the same `if (!response.ok)` block, and each
// copy was a chance to forget the error context tag or the pagination unwrap.
//
// Use these instead of hand-rolling a `fetch` sequence. They compose the same
// primitives above, so behaviour (auth refresh, Accept-Language, dev logging,
// error resolution order) is identical — there is just one copy of it.
// ─────────────────────────────────────────────────────────────────────────────

/** A value that can appear in a query string. A list becomes one repeated key. */
export type QueryValue = string | number | boolean | null | undefined | QueryScalar[];

type QueryScalar = string | number | boolean;

/**
 * Builds a query string from a plain object, skipping keys that carry no value.
 *
 * `undefined`, `null` and `''` are omitted; `false` and `0` are kept, because
 * they are meaningful filter values (`IsActive=false`, `Page=0`). This matches
 * what the hand-written builders did with their mix of `!== undefined` and
 * truthiness checks.
 *
 * An **array** value is emitted as the key repeated once per item
 * (`Types=1&Types=2`), which is how ASP.NET binds a `List<T>` parameter. Joining
 * them into `Types=1,2` instead binds to nothing, and an unknown-shaped query
 * parameter is silently ignored rather than rejected — so the filter would
 * quietly return unfiltered results. An empty array is omitted entirely.
 *
 * Keys are sent exactly as written — the API binds PascalCase parameter names,
 * and an unknown one binds to nothing rather than erroring, so a typo silently
 * returns unfiltered results. Check names against `/swagger/v1/swagger.json`.
 *
 * @returns The encoded query string WITHOUT a leading `?` (empty when nothing is set).
 */
export function buildQuery(params: Record<string, QueryValue>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, String(item));
      continue;
    }
    query.set(key, String(value));
  }
  return query.toString();
}

export interface ApiRequestOptions {
  /** HTTP method. Defaults to `GET`. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Query parameters — assembled with `buildQuery`, so empty values drop out. */
  query?: Record<string, QueryValue>;
  /**
   * Request body. A `FormData` instance is passed through untouched (the runtime
   * must set the multipart boundary); anything else is JSON-stringified.
   */
  body?: unknown;
  /** Message shown when the response carries nothing more specific. */
  fallback: string;
  /** Tag for the dev console log, e.g. `'getReviews'`. */
  context: string;
  /** Set for endpoints that take no Bearer token (the public `/auth/*` routes). */
  isPublic?: boolean;
}

/**
 * Performs a request against the API and returns the raw `Response`, throwing a
 * human-readable `Error` if the status is not ok. Prefer the typed wrappers
 * below (`apiJson` / `apiList` / `apiPage` / `apiVoid`) — reach for this only
 * when you need the `Response` itself (headers, streaming, a custom parse).
 *
 * @param path - API path beginning with a slash, e.g. `/api/reviews`.
 */
export async function apiRequest(path: string, options: ApiRequestOptions): Promise<Response> {
  const { method = 'GET', query, body, fallback, context, isPublic = false } = options;

  const queryString = query ? buildQuery(query) : '';
  const url = `${getApiBaseUrl()}${path}${queryString ? `?${queryString}` : ''}`;

  const isFormData = body instanceof FormData;

  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = isFormData ? (body as FormData) : JSON.stringify(body);
  }

  // `apiAuthFetch` sets the JSON headers itself; `apiFetch` does not, so a public
  // POST must declare them here or ASP.NET rejects the body with a 415. FormData
  // is left alone either way — the runtime sets its multipart boundary.
  if (isPublic && body !== undefined && !isFormData) {
    init.headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  }

  const response = await (isPublic ? apiFetch(url, init) : apiAuthFetch(url, init));

  if (!response.ok) {
    // Carries the status so a caller can branch on it (401 vs 500) instead of guessing from text.
    // Read the code from a copy: parseApiError consumes the body.
    const codeSource = response.clone();
    const message = await parseApiError(response, fallback, context);
    let code: string | undefined;
    let codes: string[] = [];
    let details: ApiErrorDetail[] = [];
    try {
      const parsed = (await codeSource.json()) as { code?: unknown; details?: unknown };
      if (typeof parsed?.code === 'string') code = parsed.code;
      if (Array.isArray(parsed?.details)) {
        codes = parsed.details
          .map((d) =>
            d && typeof d === 'object' ? (d as { errorCode?: unknown }).errorCode : null
          )
          .filter((c): c is string => typeof c === 'string');
        details = parsed.details
          .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
          .map((d) => ({
            field: typeof d.propertyName === 'string' ? d.propertyName : undefined,
            code: typeof d.errorCode === 'string' ? d.errorCode : undefined,
            message: typeof d.errorMessage === 'string' ? d.errorMessage : '',
          }));
      }
    } catch {
      // Not JSON — no code.
    }
    throw new ApiError(message, response.status, code, codes, details);
  }

  // A write landed, so whatever the cache holds for that resource is now behind the server.
  // Derived from the path rather than declared per call site: every service function already
  // funnels through here with the path it wrote to, so nothing has to remember to invalidate —
  // and a service function added later gets it without being told. Reads never invalidate.
  if (method !== 'GET') {
    const resource = resourceForPath(path);
    if (resource) invalidate(resource);
  }

  return response;
}

/** Request expecting a JSON object in the response body. */
export async function apiJson<T>(path: string, options: ApiRequestOptions): Promise<T> {
  const response = await apiRequest(path, options);
  return (await response.json()) as T;
}

/**
 * Request expecting a list response — returns just the items, unwrapping the
 * pagination envelope via `extractPageItems`.
 */
export async function apiList<T>(path: string, options: ApiRequestOptions): Promise<T[]> {
  return extractPageItems<T>(await apiJson<unknown>(path, options));
}

/**
 * Request expecting a list response — returns one page with the counts needed to
 * fetch the next (for `usePagedList`).
 */
export async function apiPage<T>(
  path: string,
  options: ApiRequestOptions
): Promise<PagedResult<T>> {
  return extractPage<T>(await apiJson<unknown>(path, options));
}

/**
 * Request whose response body is irrelevant (`DELETE`, the `/admin/*` approve and
 * decline actions, the booking lifecycle transitions). The body is never read, so
 * this is safe against a `204 No Content` — calling `.json()` on one would throw.
 */
export async function apiVoid(path: string, options: ApiRequestOptions): Promise<void> {
  await apiRequest(path, options);
}
