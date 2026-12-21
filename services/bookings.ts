import { wallClockNowMs } from './wall-clock';
import { apiJson, apiList, apiPage, apiVoid } from './http';
import type { PagedResult } from './http';
import { resolveImageUrl, AddressDto } from './service-providers';
import type { ServicePricingOptionDto } from './services';
import { formatShortDate } from '../i18n/dates';
import { customerName } from './users';
import { declaredWriteCurrency } from './currency';

// BookingState enum (verified /enums 2026-06-19). The API advances `state` as the
// provider acts on a booking: confirming moves it to Accepted(3), starting the
// service moves it to InProgress(4). NOTE: a confirmed booking is therefore
// state=Accepted, NOT Upcoming — code that gated on `state === Upcoming` (e.g. the
// old Live Session selectors) silently dropped every accepted booking.
export const BookingState = {
  Upcoming: 0,
  Completed: 1,
  Cancelled: 2,
  Accepted: 3,
  InProgress: 4,
  /**
   * Derived by the server, never stored: a request the provider never answered before it was due
   * to start, or a confirmed booking never started before it was due to end. It can no longer be
   * accepted or started.
   */
  Expired: 5,
} as const;

/** Row order for booking searches. Every order ends on the id, so paging never repeats a row. */
export const BookingSortBy = {
  OldestFirst: 0,
  NewestFirst: 1,
  /** Earliest appointment first — what is coming up next. */
  SoonestFirst: 2,
  /** Latest appointment first — history. */
  LatestFirst: 3,
} as const;

// BookingStatusType enum (verified /enums): the detailed lifecycle status
export const BookingStatusType = {
  ServiceRequestedByUser: 0,
  ServiceConfirmedByProvider: 1,
  PrePayment: 2,
  ServiceStarted: 3,
  ServiceEnded: 4,
  PostPayment: 5,
  DeclinedByProvider: 6,
  CancelledByUser: 7,
  /** The provider recorded that the customer did not turn up; the deposit is kept (G6). */
  CustomerNoShow: 8,
  /** The customer reported that the provider never came; everything paid went back. */
  ProviderNoShow: 9,
  /**
   * Called off by the system because the booking it was linked to in the same checkout was
   * declined or not answered; everything paid went back (2026-12-21).
   */
  CalledOffLinkedBooking: 10,
} as const;

/** BookingActor: who asked for a new time (TimeProposal.proposedBy). */
export const BookingActor = { User: 0, Provider: 1, Admin: 2 } as const;

/** TripStop: a stop of the journey the partner marks as done during the service. */
export const TripStop = { Pickup: 0, DropOff: 1 } as const;

/** Mirrors `BookingWorkflow.AutoCompleteAfter`: a service nobody ended closes 12 h after its end. */
export const AUTO_COMPLETE_AFTER_MS = 12 * 60 * 60 * 1000;

/** The balance after a card service counts as overdue this long after the end (the second reminder). */
export const BALANCE_OVERDUE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

// PaymentType enum (verified /enums): 0=Cash, 1=Card, 2=BankTransfer, 3=Wallet
export const PaymentType = { Cash: 0, Card: 1, BankTransfer: 2, Wallet: 3 } as const;

/** Mirrors `BookingWorkflow.NoShowWindow`: a no-show can be recorded until a day after the end. */
export const NO_SHOW_WINDOW_MS = 24 * 60 * 60 * 1000;

type LifecycleFields = {
  currentStatus?: number | null;
  paymentType?: number | null;
  depositAmount?: number | null;
  bookingFrom: string;
  bookingTo: string;
};

/**
 * A card booking whose deposit is still unpaid. Paying the deposit moves a confirmed booking to
 * PrePayment, so "confirmed and asks for a deposit" is exactly "waiting for it". The server refuses
 * to start such a booking (StartServiceCommandValidator, app review G3); cash bookings settle with
 * the provider and are exempt.
 */
export function awaitingDeposit(
  b: Pick<LifecycleFields, 'currentStatus' | 'paymentType' | 'depositAmount'>
): boolean {
  return (
    b.currentStatus === BookingStatusType.ServiceConfirmedByProvider &&
    b.paymentType !== PaymentType.Cash &&
    (b.depositAmount ?? 0) > 0
  );
}

/**
 * Mirrors `BookingWorkflow.CanMarkNoShow`: a confirmed booking (deposit paid or not), from its
 * start until a day after its end (app review G6).
 */
export function canMarkNoShow(b: LifecycleFields, now: number = wallClockNowMs()): boolean {
  if (
    b.currentStatus !== BookingStatusType.ServiceConfirmedByProvider &&
    b.currentStatus !== BookingStatusType.PrePayment
  ) {
    return false;
  }
  const from = parseBookingDate(b.bookingFrom).getTime();
  const to = parseBookingDate(b.bookingTo).getTime();
  return now >= from && now <= to + NO_SHOW_WINDOW_MS;
}

/**
 * Mirrors `BookingWorkflow.CanReportProviderNoShow`: the customer may say the partner never came in
 * the same window the partner has for a customer no-show (whoever records first decides).
 */
export const canReportProviderNoShow = canMarkNoShow;

/**
 * Mirrors `BookingWorkflow.CanChangeTime`: a request or a confirmed booking (deposit paid or not)
 * that has not started and has not expired may move to another time.
 */
export function canChangeTime(
  b: LifecycleFields & { isExpired?: boolean },
  now: number = wallClockNowMs()
): boolean {
  if (
    b.currentStatus !== BookingStatusType.ServiceRequestedByUser &&
    b.currentStatus !== BookingStatusType.ServiceConfirmedByProvider &&
    b.currentStatus !== BookingStatusType.PrePayment
  ) {
    return false;
  }
  return !b.isExpired && parseBookingDate(b.bookingFrom).getTime() > now;
}

type NestedPhoto = { src?: string | null; isSelected?: boolean };
type NestedEntity = { name?: string | null; photos?: NestedPhoto[]; id?: number | null };

/**
 * The booked pet as a booking read carries it: what a partner needs to decide on a request and
 * to do the job. Until 2026-11 it was a name and photos, so the request card could not say
 * whether it was a dog or a cat (app review 2026-11-13, finding 30).
 */
export type BookingPet = NestedEntity & {
  /** PetSpeciesType flag. */
  type?: number | null;
  breed?: string | null;
  /** Sex: 1 male, 2 female, 3 unknown. */
  sex?: number | null;
  /** "YYYY-MM-DD". */
  dateOfBirth?: string | null;
  weightKg?: number | null;
  dietaryNotes?: string | null;
  favoriteFood?: string | null;
  additionalNotes?: string | null;
  hasSpecialNeeds?: boolean;
};

export type BookingDto = {
  id?: number | null;
  userId: number;
  serviceProviderId: number;
  serviceId: number;
  petId: number;
  priceCurrency?: string | null;
  state: number;
  /** True when the server derived the Expired state (see BookingState.Expired). */
  isExpired?: boolean;
  cancelReason?: string | null;
  /** The customer's note for the provider (max 1000 characters). */
  note?: string | null;
  bookingFrom: string; // ISO date-time
  bookingTo: string; // ISO date-time
  basePrice: number;
  discountAmount: number;
  totalPrice: number;
  // The chosen service pricing option (duration/price variant). REQUIRED when
  // the booked service defines pricingOptions (else 422 "This service defines
  // pricing options; PricingOptionId is required."); must be null for option-less services.
  // With an option set the server derives bookingTo (= bookingFrom +
  // durationMinutes) and basePrice (= option price, discount applied) itself.
  pricingOptionId?: number | null;
  // READ-only nested echo of the chosen option (GET only).
  pricingOption?: ServicePricingOptionDto | null;
  paymentType: number;
  paymentMethodId: number; // REQUIRED — must reference an existing PaymentMethod
  currentStatus: number;
  // Add-on selection — WRITE side: ids only. Each entry names one of the booked
  // service's `additionalServices`. Prices are ALWAYS resolved server-side (from the
  // service's catalog and, for a per-distance extra, the measured leg) and frozen on
  // the booking — the client never sends an amount. On update the array is the
  // desired full set, so a deselected extra loses its line entirely.
  // On READ the same field comes back enriched: see BookingAdditionalServiceReadDto.
  additionalServices?: BookingAdditionalServiceReadDto[] | BookingAdditionalServiceRef[];
  // Add-on money — READ-only, computed by the server (a client-sent totalPrice is
  // recomputed server-side).
  addOnsTotal?: number | null;
  depositAmount?: number | null;
  // Populated on GET (read-only nested includes):
  serviceProvider?: NestedEntity | null;
  /**
   * `type` is the service's ServiceProviderType (the calendar's label and colour);
   * `supportsLiveTracking` says the customer can follow it on a map while it is under way.
   */
  service?: (NestedEntity & { type?: number | null; supportsLiveTracking?: boolean | null }) | null;
  pet?: BookingPet | null;
  // The booker — populated on GET since the API update (was always null before)
  user?: {
    id?: number | null;
    userName?: string | null;
    /** "Ana P." — see `customerName`. */
    displayName?: string | null;
    email?: string | null;
    photos?: NestedPhoto[];
  } | null;
  /** The customer's review of this booking, with where it stands in moderation. */
  review?: {
    rating?: number | null;
    /** ApprovalStatus: waiting, published or not published (with the reason). */
    approvalStatus?: number | null;
    declineReason?: string | null;
  } | null;
  // The read DTO now returns the pickup/leave-over addresses nested under
  // `location` (location.pickupAddress / location.leaveOverAddress) — the booking
  // POST persists them since the 2026-06 update (BACKEND_GAPS B2 resolved). The
  // top-level `pickupAddress`/`leaveOverAddress` are backfilled from `location`
  // by withResolvedAddresses() in the read/create paths so existing consumers
  // (BookingDetails, LiveSession) keep reading them top-level.
  pickupAddress?: AddressDto | null;
  leaveOverAddress?: AddressDto | null;
  location?: BookingLocationDto | null;
  /**
   * Where the service happens — its own address, else the partner's business address, else the
   * partner's account address (the address its page shows). On `getBooking` (find) only.
   */
  serviceAddress?: AddressDto | null;
  /**
   * A higher price the partner asked for before confirming, waiting for the customer to accept
   * (which confirms the booking) or decline (which withdraws the request). Null when none waits.
   */
  priceProposal?: BookingPriceProposal | null;
  /**
   * Goes ahead only with another of the customer's bookings from the same checkout: if that one is
   * declined or not answered, this one is called off with a full refund. Everyone sees this.
   */
  isConditional?: boolean;
  /** Which bookings it goes with: the customer's and admins' only (a partner never learns which). */
  dependsOn?: BookingLinkDto[] | null;
  /** A new start one side asked for, waiting for the other; the booking keeps its length. */
  timeProposal?: BookingTimeProposal | null;
  createdAt?: string;
  updatedAt?: string;
};

export type BookingPriceProposal = {
  basePrice: number;
  discountAmount: number;
  totalPrice: number;
  depositAmount: number;
  proposedAt: string;
};

export type BookingTimeProposal = {
  bookingFrom: string;
  bookingTo: string;
  /** BookingActor: 0 the customer, 1 the partner. */
  proposedBy: number;
  proposedAt: string;
};

/**
 * Write-side location for a booking. The pickup/leave-over addresses are sent
 * INLINE in the booking POST (never via a separate /api/addresses call). Read
 * DTOs expose the resolved pickupAddress/leaveOverAddress top-level.
 */
export type BookingLocationDto = {
  id?: number | null;
  pickupAddressId?: number | null;
  leaveOverAddressId?: number | null;
  pickupAddress?: AddressDto | null;
  leaveOverAddress?: AddressDto | null;
  // The measured road distance of each journey, in km, beside the address it was
  // measured against. READ: what the server routed when it priced the booking.
  // WRITE: leave both undefined — the server measures them (real routing + geocoding,
  // server-held key). Sending a value overrides the measurement, which is for operator
  // correction only; the client must not measure distances, because they set the price.
  pickupDistanceKm?: number | null;
  leaveOverDistanceKm?: number | null;
  /**
   * Where the service takes place, for a service at the customer's (`details.venue`). WRITE: an
   * address of the customer's by id, or a new one inline; the booking keeps its own copy.
   */
  venueAddressId?: number | null;
  venueAddress?: AddressDto | null;
  /** READ: when the partner marked the pet picked up / dropped off (real instants). */
  pickedUpAt?: string | null;
  droppedOffAt?: string | null;
};

/** What a booking sends to select an extra: the catalog id, nothing else. */
export type BookingAdditionalServiceRef = { additionalServiceId: number };

/**
 * One extra charged on a booking — a self-explaining line on the bill, all of it frozen
 * when the booking was priced. A per-distance line carries the fees and THIS LEG's
 * distance behind its amount, so a client can render "200 + 8.4 km × 50 = 620" without
 * recomputing anything.
 */
export type BookingAdditionalServiceReadDto = {
  id?: number | null;
  /** The service's catalog entry; null if the provider has since removed it. */
  additionalServiceId?: number | null;
  /** AdditionalServiceKind as booked — show it with `addonLabel`. */
  kind: number;
  chargeType: number;
  /** Which journey this line paid for (see DistanceLeg); null for a flat line. */
  distanceLeg?: number | null;
  price: number;
  baseFee?: number | null;
  perKmFee?: number | null;
  distanceKm?: number | null;
};

/**
 * The fields the booking POST actually accepts (matches the server write DTO).
 * `state`/`currentStatus` are intentionally absent — they're read-only and
 * advanced only via the dedicated lifecycle endpoints, not the create/PUT body.
 */
type WritableBookingCreate = {
  id?: number | null;
  userId: number;
  serviceProviderId: number;
  serviceId: number;
  petId: number;
  priceCurrency?: string | null;
  bookingFrom: string;
  bookingTo: string;
  basePrice: number;
  discountAmount: number;
  totalPrice: number;
  pricingOptionId?: number | null;
  paymentType: number;
  paymentMethodId: number;
  // Ids only — the server prices each extra and freezes it as a bill line. No amounts, and no
  // distances: it measures each trip leg itself from the addresses under `location`.
  additionalServices?: BookingAdditionalServiceRef[];
  location?: BookingLocationDto | null;
  note?: string | null;
};

/**
 * The booking read DTO returns the pickup/leave-over addresses nested under
 * `location` (BACKEND_GAPS B2 resolved — they now persist and round-trip). For
 * compatibility with consumers that read `pickupAddress`/`leaveOverAddress`
 * top-level, this backfills the top-level fields from `location` when present.
 * Applied at the service boundary (getBooking/getBookings/createBooking).
 */
function withResolvedAddresses(dto: BookingDto): BookingDto {
  if (!dto?.location) return dto;
  return {
    ...dto,
    pickupAddress: dto.pickupAddress ?? dto.location.pickupAddress ?? null,
    leaveOverAddress: dto.leaveOverAddress ?? dto.location.leaveOverAddress ?? null,
  };
}

/**
 * Display key derived from BookingState. 'booked' = Accepted (provider
 * confirmed, not started); 'in-progress' = InProgress (service underway).
 * These are internal keys — user-facing text comes from tEnum('bookingState').
 * Active (non-terminal) labels group under the MyBookings "Upcoming" tab.
 */
export type BookingStatusLabel =
  | 'upcoming'
  | 'booked'
  | 'in-progress'
  | 'completed'
  | 'cancelled'
  | 'expired';

/** The statusLabels that count as active/not-yet-finished (MyBookings "Upcoming" tab). */
export const ACTIVE_STATUS_LABELS: readonly BookingStatusLabel[] = [
  'upcoming',
  'booked',
  'in-progress',
];

/** UI-friendly booking shape for MyBookingsScreen / schedule views. */
export type BookingViewModel = {
  id: number;
  providerName: string;
  providerId: number;
  serviceName: string;
  serviceId: number;
  petName: string;
  petId: number;
  date: string; // formatted, e.g. "Jun 15, 2026"
  time: string; // formatted, e.g. "10:00 AM"
  /** The booked window, "10:00 – 11:00" (just the start when the end is missing). */
  timeRange: string;
  bookingFrom: string; // raw ISO
  price: number;
  currency: string | null; // server-stamped from the provider; format via formatMoney
  state: number; // BookingState
  status: number; // BookingStatusType
  statusLabel: BookingStatusLabel;
  image: string;
  rating?: number; // from the booking's review, when one exists
  clientName: string; // the booker (from the populated `user` include)
  clientEmail: string;
  clientAvatar: string;
};

/**
 * Booking times are naive wall-clock values that the API serializes with a UTC
 * offset suffix (e.g. "2026-06-18T13:00:00+00:00" means 13:00 *local*, not 13:00
 * UTC). Parsing them with `new Date(iso)` would convert from UTC and shift the
 * displayed time by the device's offset. This drops the trailing offset/Z so the
 * wall-clock components are read in the current timezone. Use this everywhere a
 * booking's `bookingFrom`/`bookingTo` is read for display or comparison.
 */
export function parseBookingDate(iso?: string | null): Date {
  if (!iso) return new Date(NaN);
  return new Date(iso.replace(/(?:Z|[+-]\d{2}:?\d{2})$/, ''));
}

/** The body one booking is created (and quoted) with. */
export function bookingCreateBody(input: CreateBookingInput): WritableBookingCreate {
  return round2Payload(toCreateBody(input));
}

/**
 * Inverse of parseBookingDate for the write side: a local Date → a naive
 * "YYYY-MM-DDTHH:mm:ss" string (no offset), so a booking created from a picked
 * local time round-trips back to the same wall-clock under parseBookingDate.
 */
export function formatBookingDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// Money formatting lives in ./currency — it is not a booking concern (services, stats, discounts
// and promotions all format prices too), and burying it here made it easy to miss and re-invent.
//
// Deliberately NOT re-exported from here: a re-export makes `bookings` a second, equally valid
// import path for the same symbol, which is how it got hard to find in the first place — and it
// puts money formatting behind this module's initialization. Import from './currency' directly.

function firstPhoto(entity?: NestedEntity | null): string {
  const photos = entity?.photos ?? [];
  const selected = photos.find((p) => p.isSelected) ?? photos[0];
  return resolveImageUrl(selected?.src);
}

function formatDate(iso: string): string {
  const d = parseBookingDate(iso);
  if (isNaN(d.getTime())) return '';
  return formatShortDate(d);
}

function formatTime(iso: string): string {
  const d = parseBookingDate(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function stateToLabel(state: number): BookingViewModel['statusLabel'] {
  if (state === BookingState.Expired) return 'expired';
  if (state === BookingState.Completed) return 'completed';
  if (state === BookingState.Cancelled) return 'cancelled';
  if (state === BookingState.Accepted) return 'booked';
  if (state === BookingState.InProgress) return 'in-progress';
  return 'upcoming';
}

export function bookingToViewModel(dto: BookingDto): BookingViewModel {
  return {
    id: dto.id ?? 0,
    providerName: dto.serviceProvider?.name ?? 'Provider',
    providerId: dto.serviceProviderId,
    serviceName: dto.service?.name ?? 'Service',
    serviceId: dto.serviceId,
    petName: dto.pet?.name ?? 'Pet',
    petId: dto.petId,
    date: formatDate(dto.bookingFrom),
    time: formatTime(dto.bookingFrom),
    timeRange: [formatTime(dto.bookingFrom), dto.bookingTo ? formatTime(dto.bookingTo) : '']
      .filter(Boolean)
      .join(' – '),
    bookingFrom: dto.bookingFrom,
    price: dto.totalPrice,
    currency: dto.priceCurrency ?? null,
    state: dto.state,
    status: dto.currentStatus,
    statusLabel: stateToLabel(dto.state),
    image: firstPhoto(dto.serviceProvider) || firstPhoto(dto.pet),
    rating: dto.review?.rating ?? undefined,
    clientName: customerName(dto.user),
    clientEmail: dto.user?.email ?? '',
    clientAvatar: firstPhoto(dto.user),
  };
}

/** One step of a booking's status trail (`GET /api/booking-statuses?BookingId=`). */
export type BookingStatusEntry = {
  id: number;
  bookingId: number;
  /** BookingStatusType. */
  status: number;
  /** A real instant (UTC), unlike the booking's own wall-clock times. */
  changedAt: string;
  notes?: string | null;
};

/**
 * A booking's history, oldest first: requested, confirmed, paid, started, ended, called off.
 * Readable by its customer, its provider and admins. The trail was always recorded; no screen
 * showed it (app review 2026-11-13, finding 38).
 */
export async function getBookingHistory(bookingId: number): Promise<BookingStatusEntry[]> {
  const items = await apiList<BookingStatusEntry>('/api/booking-statuses', {
    query: { BookingId: bookingId, Page: 1, PerPage: 50 },
    fallback: 'Failed to load the booking history.',
    context: 'getBookingHistory',
  });
  return [...items].sort((a, b) => a.id - b.id);
}

export type GetBookingsParams = {
  userId?: number;
  serviceProviderId?: number;
  serviceId?: number;
  petId?: number;
  /** One effective state (the server derives Expired; Upcoming excludes expired requests). */
  state?: number;
  /** Any of several effective states. */
  states?: number[];
  currentStatus?: number;
  bookingFrom?: string;
  bookingTo?: string;
  /** BookingSortBy. Defaults server-side to OldestFirst — pass one explicitly for a list. */
  sortBy?: number;
  /**
   * A search box (the admin Bookings screen, finding 41): a booking number ("#50388"), or part of
   * the customer's name, username or email, the partner's, the service's or the pet's name.
   */
  query?: string;
  page?: number;
  perPage?: number;
};

function bookingQuery(params?: GetBookingsParams) {
  return {
    UserId: params?.userId,
    ServiceProviderId: params?.serviceProviderId,
    ServiceId: params?.serviceId,
    PetId: params?.petId,
    State: params?.state,
    States: params?.states?.length ? params.states : undefined,
    CurrentStatus: params?.currentStatus,
    BookingFrom: params?.bookingFrom,
    BookingTo: params?.bookingTo,
    SortBy: params?.sortBy,
    Query: params?.query || undefined,
  };
}

/**
 * ONE page of bookings. Lists must page (usePagedList) or call `getAllBookings`: an account's
 * bookings outgrow any single page, and reading only the first one used to hide every booking
 * after the 50th — the newest ones — from My Bookings, Requests and the schedule.
 */
/**
 * Re-prices a request before the provider confirms it (`POST /bookings/{id}/adjust-price`,
 * provider-only, refused once the booking is confirmed). Only the service price changes; extras
 * keep their own lines, the server recomputes the total and tells the customer. The amount is in
 * the provider's display currency and is declared so the server converts it to storage.
 */
export async function adjustBookingPrice(
  id: number,
  basePrice: number,
  currency?: string | null
): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>(`/bookings/${id}/adjust-price`, {
      method: 'POST',
      body: { basePrice, currency: declaredWriteCurrency(currency) },
      fallback: 'Failed to adjust the price.',
      context: 'adjustBookingPrice',
    })
  );
}

export async function getBookings(params?: GetBookingsParams): Promise<BookingDto[]> {
  const items = await apiList<BookingDto>('/api/bookings', {
    query: { ...bookingQuery(params), Page: params?.page ?? 1, PerPage: params?.perPage ?? 50 },
    fallback: 'Failed to load bookings.',
    context: 'getBookings',
  });
  return items.map(withResolvedAddresses);
}

/** One page with its counts, for usePagedList. */
export async function getBookingsPage(
  params: GetBookingsParams,
  page: number
): Promise<PagedResult<BookingDto>> {
  const result = await apiPage<BookingDto>('/api/bookings', {
    query: { ...bookingQuery(params), Page: page, PerPage: params.perPage ?? 20 },
    fallback: 'Failed to load bookings.',
    context: 'getBookingsPage',
  });
  return { ...result, items: result.items.map(withResolvedAddresses) };
}

/** Rows matching a query, without the rows — for tab badges. */
export async function countBookings(params: GetBookingsParams): Promise<number> {
  const result = await apiPage<BookingDto>('/api/bookings', {
    query: { ...bookingQuery(params), Page: 1, PerPage: 1 },
    fallback: 'Failed to load bookings.',
    context: 'countBookings',
  });
  return result.totalItems;
}

/**
 * Every booking matching a query, paging through the server's 200-row cap. For views that need the
 * whole set at once — a calendar month, a provider's request inbox — always with a filter that keeps
 * the set bounded (a date range, a state).
 */
export async function getAllBookings(params: GetBookingsParams): Promise<BookingDto[]> {
  const all: BookingDto[] = [];
  for (let page = 1; page <= 50; page++) {
    const result = await getBookingsPage({ ...params, perPage: 200 }, page);
    all.push(...result.items);
    if (!result.hasMore) break;
  }
  return all;
}

export async function getBooking(id: number): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>(`/api/bookings/${id}`, {
      fallback: 'Failed to load booking.',
      context: 'getBooking',
    })
  );
}

export type CreateBookingInput = {
  userId: number;
  serviceProviderId: number;
  serviceId: number;
  petId: number;
  paymentMethodId: number; // REQUIRED — see API note below
  bookingFrom: string; // ISO date-time
  bookingTo: string; // ISO date-time
  /**
   * IGNORED SERVER-SIDE (since 2026-08-06) — kept because the quote returns them and the
   * booking read carries them back, so the flow reads more honestly sending what it was
   * quoted than sending nothing.
   *
   * The server derives base/discount from the booked service (or the chosen pricing option)
   * on create, and `totalPrice` is computed from them plus the add-on lines; only a
   * provider's `POST /bookings/{id}/adjust-price` can override a price afterwards. Before
   * that fix the client's numbers were trusted whenever the service had no live promotion,
   * so a 100 RSD service could be booked for 1 — the reason not to reintroduce a code path
   * that "corrects" a price here.
   */
  basePrice: number;
  discountAmount?: number;
  totalPrice: number;
  // The chosen pricing option — REQUIRED when the service defines
  // pricingOptions. The server derives bookingTo/basePrice from the option.
  pricingOptionId?: number;
  paymentType?: number; // defaults to Card
  // NOTE: there is deliberately no priceCurrency input — the server stamps it
  // from the booked service's provider (Currency, default EUR) and ignores any
  // client-sent value, like the other server-authoritative price fields.
  // Where the pet is collected / returned. Posted inline under `location`; the read DTO returns
  // them under `location.pickupAddress` / `location.leaveOverAddress` (backfilled top-level by
  // withResolvedAddresses). The server measures each trip leg from these — provider to the pickup
  // address, and the leave-over address back to the provider — so a per-distance extra bills the
  // journey it actually performs.
  pickupAddress?: AddressDto;
  leaveOverAddress?: AddressDto;
  /** Where the service takes place, for a service at the customer's (by id when saved). */
  venueAddress?: AddressDto;
  // The extras to buy, by their AdditionalService id. Ids only: the server resolves each price
  // from the booked service's catalog and freezes it as a line item on the booking. There is
  // deliberately no way to send a price or a distance — both decide what is charged.
  additionalServiceIds?: number[];
  /** For the provider: anything they should know (max 1000 characters). */
  note?: string | null;
};

/**
 * Rounds every number in an outgoing payload to at most 2 decimals, recursing
 * into nested objects and arrays. `latitude`/`longitude` are left at full
 * precision on purpose — rounding a coordinate to 2 decimals shifts it by up to
 * ~1km. Integers round to themselves, so ids / enum values / flags are
 * unaffected; only fractional money and distance values change. Applied to every
 * booking payload so no price or distance field is ever sent with >2 decimals.
 */
function round2Payload<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? Math.round(value * 100) / 100 : value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((v) => round2Payload(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = k === 'latitude' || k === 'longitude' ? v : round2Payload(v);
    }
    return out as unknown as T;
  }
  return value;
}

/**
 * Creates a booking.
 *
 * IMPORTANT (verified against the live API): a booking REQUIRES a valid
 * `paymentMethodId` referencing an existing PaymentMethod for the user.
 * Posting without one (null / 0 / missing) returns 422. New bookings start
 * with state = Upcoming and currentStatus = ServiceRequestedByUser.
 */
function toCreateBody(input: CreateBookingInput): WritableBookingCreate {
  // `state` / `currentStatus` are NOT part of the write DTO — the server sets the
  // initial values (Upcoming / ServiceRequestedByUser) and advances them only via
  // the dedicated lifecycle endpoints (confirm/decline/start/complete/cancel).
  const body: WritableBookingCreate = {
    id: 0,
    userId: input.userId,
    serviceProviderId: input.serviceProviderId,
    serviceId: input.serviceId,
    petId: input.petId,
    // Server-stamped from the provider's currency; sent null so it's obvious
    // the client doesn't choose it.
    priceCurrency: null,
    bookingFrom: input.bookingFrom,
    bookingTo: input.bookingTo,
    basePrice: input.basePrice,
    discountAmount: input.discountAmount ?? 0,
    totalPrice: input.totalPrice,
    // When set, the server derives bookingTo/basePrice from the option — the
    // computed values above are still sent but ignored for option bookings.
    pricingOptionId: input.pricingOptionId ?? null,
    paymentType: input.paymentType ?? PaymentType.Card,
    paymentMethodId: input.paymentMethodId,
    // The selected extras, by id. The server prices each one from the service's catalog and
    // freezes it as a bill line, overriding the totalPrice sent above.
    additionalServices: (input.additionalServiceIds ?? []).map((id) => ({
      additionalServiceId: id,
    })),
    note: input.note?.trim() || null,
  };

  const location = toBookingLocation(
    input.pickupAddress,
    input.leaveOverAddress,
    input.venueAddress
  );
  if (location) body.location = location;

  return body;
}

/**
 * The write-side `location` for a booking or a quote. A saved address (one with an id: the
 * customer's home address from their profile) is sent by id and the server stores a copy of it on
 * the booking, so editing the profile later moves no booking; a place picked on the map has no id
 * and goes inline (never through /api/addresses). The server accepts an id only for an address
 * the account may use.
 */
export function toBookingLocation(
  pickup: AddressDto | null | undefined,
  leaveOver: AddressDto | null | undefined,
  venue?: AddressDto | null
): BookingLocationDto | undefined {
  if (!pickup && !leaveOver && !venue) return undefined;
  const saved = (a: AddressDto | null | undefined) => (a?.id && a.id > 0 ? a.id : null);
  return {
    pickupAddressId: saved(pickup),
    pickupAddress: saved(pickup) ? null : (pickup ?? null),
    leaveOverAddressId: saved(leaveOver),
    leaveOverAddress: saved(leaveOver) ? null : (leaveOver ?? null),
    ...(venue ? { venueAddressId: saved(venue), venueAddress: saved(venue) ? null : venue } : {}),
  };
}

export async function createBooking(input: CreateBookingInput): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>('/api/bookings', {
      method: 'POST',
      body: round2Payload(toCreateBody(input)),
      fallback: 'Failed to create booking.',
      context: 'createBooking',
    })
  );
}

/** The most appointments one checkout may hold — the server's CreateBookingsBatchCommandValidator. */
export const MAX_BATCH_APPOINTMENTS = 60;

/** One of the customer's bookings a booking goes ahead only with. */
export type BookingLinkDto = {
  bookingId: number;
  serviceName?: string | null;
  bookingFrom: string;
};

/** Appointment `booking` goes ahead only with appointment `dependsOn`, by position in the checkout. */
export type CheckoutLink = { booking: number; dependsOn: number };

/**
 * Several appointments in one checkout, created all or nothing. If any one is refused — a slot just
 * taken, a lead time missed — none is kept, so a retry cannot double-book the ones that had
 * succeeded. A 422 names the failing appointment as `Bookings[i]`.
 *
 * With links (an appointment that goes ahead only with an earlier one, 2026-12-21) it goes to
 * `POST /api/bookings/checkout`; without, to `POST /api/bookings/batch` as before, so a checkout
 * with nothing linked keeps working against a server that doesn't know the new route yet.
 */
export async function createBookings(
  inputs: CreateBookingInput[],
  links: CheckoutLink[] = []
): Promise<BookingDto[]> {
  const bookings = inputs.map(bookingCreateBody);
  const created = await apiJson<BookingDto[]>(
    links.length > 0 ? '/api/bookings/checkout' : '/api/bookings/batch',
    {
      method: 'POST',
      body: links.length > 0 ? { bookings, links } : bookings,
      fallback: 'Failed to create booking.',
      context: 'createBookings',
    }
  );
  return created.map(withResolvedAddresses);
}

/**
 * The reason exactly as the person wrote it (trimmed), or the fallback only when they wrote none.
 * It is stored on the booking and shown to the other side, so a short reason is never replaced:
 * this used to swap anything under 10 characters for a generic sentence.
 */
function ensureCancelReason(reason: string | null | undefined, fallback: string): string {
  const trimmed = (reason ?? '').trim();
  return trimmed || fallback;
}

/**
 * POSTs one of the dedicated lifecycle transitions under `/bookings/{id}/…`.
 *
 * These endpoints all share a shape — id in the path, an optional `{ reason }`
 * body, the updated booking back — so they run through here rather than
 * repeating the request five times. Note the path has NO `/api` prefix, unlike
 * the CRUD routes above.
 */
function bookingTransition(
  id: number | null | undefined,
  action: string,
  fallback: string,
  context: string,
  reason?: string
): Promise<BookingDto> {
  return apiJson<BookingDto>(`/bookings/${id}/${action}`, {
    method: 'POST',
    body: reason === undefined ? undefined : { reason },
    fallback,
    context,
  });
}

/**
 * Live Session — partner taps "Start Service". Uses the dedicated
 * POST /bookings/{id}/start-service endpoint (moves the booking to
 * ServiceStarted, currentStatus = 3), mirroring confirm/decline rather than the
 * generic status PUT.
 */
export function startBookingService(booking: BookingDto): Promise<BookingDto> {
  return bookingTransition(
    booking.id,
    'start-service',
    'Failed to start service.',
    'startBookingService'
  );
}

/**
 * Live Session — partner taps "End Service". Uses the dedicated
 * POST /bookings/{id}/complete-service endpoint (moves the booking to
 * ServiceEnded, currentStatus = 4). Preferred over the generic status PUT, which
 * can 500 on the completion email for an invalid recipient (the seed `admin`,
 * BACKEND_GAPS B4); LiveSession still re-fetches on error as a guard.
 */
export function endBookingService(booking: BookingDto): Promise<BookingDto> {
  return bookingTransition(
    booking.id,
    'complete-service',
    'Failed to complete service.',
    'endBookingService'
  );
}

/**
 * Provider accepts a pending booking request via POST /bookings/{id}/confirm.
 * Sets currentStatus = ServiceConfirmedByProvider and returns the full booking.
 * GUARD (verified live): only bookings still in ServiceRequestedByUser can be
 * confirmed — anything else 422s ("Only bookings with status
 * ServiceRequestedByUser can be decided on.").
 */
export function confirmBooking(id: number): Promise<BookingDto> {
  return bookingTransition(id, 'confirm', 'Failed to accept booking.', 'confirmBooking');
}

/**
 * Provider declines a booking via POST /bookings/{id}/decline: a request, or one they already
 * confirmed (deposit paid or not) until it starts, which is how a partner calls off a booking
 * (app review G4). Sets state = Cancelled, currentStatus = DeclinedByProvider, stores the reason
 * as cancelReason, and the customer gets back everything they paid.
 */
export function declineBooking(id: number, reason?: string): Promise<BookingDto> {
  return bookingTransition(
    id,
    'decline',
    'Failed to decline booking.',
    'declineBooking',
    // The decline body's `reason` is required server-side; a blank one gets a generic reason.
    ensureCancelReason(reason, 'Declined by the provider.')
  );
}

/**
 * Cancels an already-accepted booking via the dedicated POST /bookings/{id}/cancel
 * endpoint (sets state = Cancelled, currentStatus = CancelledByUser and stores the
 * reason). This replaces the old PUT-with-state approach, which no longer works
 * now that `state` was removed from the booking write DTO. The `reason` field is
 * required (≥10 chars, like decline) — a blank/short one falls back to a generic.
 */
/** The customer calls off a booking, saying why — the provider sees the reason. */
export function cancelBooking(booking: BookingDto, reason: string): Promise<BookingDto> {
  return bookingTransition(
    booking.id,
    'cancel',
    'Failed to cancel booking.',
    'cancelBooking',
    ensureCancelReason(reason, 'Cancelled by the user.')
  );
}

/**
 * The provider records that the customer did not turn up (POST /bookings/{id}/no-show), from the
 * booking's start until a day after its end. The deposit stays with the provider, anything paid
 * beyond it goes back, and the customer is told with the note (app review G6).
 */
export function markNoShow(id: number, note: string): Promise<BookingDto> {
  return bookingTransition(
    id,
    'no-show',
    'Failed to record the no-show.',
    'markNoShow',
    ensureCancelReason(note, 'The customer did not show up.')
  );
}

/**
 * The customer reports that the partner never came (POST /bookings/{id}/provider-no-show), from
 * the start until a day after the end. Everything paid goes back; the partner and the admins are told.
 */
export function reportProviderNoShow(id: number, note?: string): Promise<BookingDto> {
  return bookingTransition(
    id,
    'provider-no-show',
    'Failed to send the report.',
    'reportProviderNoShow',
    ensureCancelReason(note, 'The provider did not come.')
  );
}

/** The partner marks the pet picked up or dropped off during the service; the customer is told. */
export async function recordTripStop(id: number, stop: number): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>(`/bookings/${id}/trip-stop`, {
      method: 'POST',
      body: { stop },
      fallback: 'Failed to save the stop.',
      context: 'recordTripStop',
    })
  );
}

/** The customer accepts the higher price the partner asked for; the booking is then confirmed. */
export function acceptPriceChange(id: number): Promise<BookingDto> {
  return bookingTransition(id, 'accept-price', 'Failed to accept the price.', 'acceptPriceChange');
}

/** The customer declines the higher price; the request is withdrawn, with nothing charged. */
export function declinePriceChange(id: number): Promise<BookingDto> {
  return bookingTransition(
    id,
    'decline-price',
    'Failed to decline the price.',
    'declinePriceChange'
  );
}

/**
 * Either side asks to move a booking to a new start (wall-clock, like every booking time); it keeps
 * its length. A request the partner hasn't answered moves at once when the customer asks.
 */
export async function proposeBookingTime(id: number, bookingFrom: string): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>(`/bookings/${id}/propose-time`, {
      method: 'POST',
      body: { bookingFrom },
      fallback: 'Failed to ask for the new time.',
      context: 'proposeBookingTime',
    })
  );
}

/** The other side accepts the new time; the booking moves. */
export function acceptBookingTime(id: number): Promise<BookingDto> {
  return bookingTransition(
    id,
    'accept-time',
    'Failed to accept the new time.',
    'acceptBookingTime'
  );
}

/** Declines the other side's new time, or withdraws your own; the booking stays as it was. */
export function declineBookingTime(id: number): Promise<BookingDto> {
  return bookingTransition(
    id,
    'decline-time',
    'Failed to answer the new time.',
    'declineBookingTime'
  );
}

export function deleteBooking(id: number): Promise<void> {
  return apiVoid(`/api/bookings/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete booking.',
    context: 'deleteBooking',
  });
}

/**
 * Folds a lifecycle transition's result into a list the screen already holds, so a confirm or
 * decline costs one request instead of two.
 *
 * All six transition endpoints return the updated booking, but the only thing they *change* is
 * where it sits in the lifecycle — `BookingWorkflow` validates the move, syncs `state`, appends
 * a history row and notifies. So merge those fields rather than swapping the row wholesale: the
 * card keeps the `user`/`pet`/`service` includes and the frozen bill lines it renders from,
 * whatever the transition response happens to embed.
 *
 * The row is matched by id and left untouched when the list doesn't hold it.
 */
export function applyBookingTransition(bookings: BookingDto[], updated: BookingDto): BookingDto[] {
  return bookings.map((b) =>
    b.id != null && b.id === updated.id
      ? {
          ...b,
          state: updated.state,
          currentStatus: updated.currentStatus,
          cancelReason: updated.cancelReason ?? b.cancelReason,
          updatedAt: updated.updatedAt ?? b.updatedAt,
        }
      : b
  );
}

/**
 * What support does to a booking (app review 2026-11-13, finding 40). Each is the lifecycle move of
 * the side it stands in for, with a reason both sides are told.
 */
export const AdminBookingAction = {
  /** Called off as the partner's decline: everything paid goes back. */
  CallOffWithFullRefund: 0,
  /** Called off as the customer's cancellation: a paid deposit stays with the partner. */
  CallOffKeepingDeposit: 1,
  /** Marked done (started first when it wasn't). */
  Complete: 2,
  /** The customer never came; the deposit stays. */
  CustomerNoShow: 3,
  /** The partner never came; everything paid goes back. */
  ProviderNoShow: 4,
} as const;
export type AdminBookingActionValue = (typeof AdminBookingAction)[keyof typeof AdminBookingAction];

/** The actions that fit a booking's status — the server's `AdminBookingActionCommand.Fits`. */
export function adminActionsFor(
  booking: Pick<BookingDto, 'currentStatus' | 'bookingFrom'>,
  now: number = wallClockNowMs()
): AdminBookingActionValue[] {
  const s = booking.currentStatus;
  const notStarted =
    s === BookingStatusType.ServiceRequestedByUser ||
    s === BookingStatusType.ServiceConfirmedByProvider ||
    s === BookingStatusType.PrePayment;
  const confirmed =
    s === BookingStatusType.ServiceConfirmedByProvider || s === BookingStatusType.PrePayment;
  const due = parseBookingDate(booking.bookingFrom).getTime() <= now;
  const actions: AdminBookingActionValue[] = [];
  if (notStarted) {
    actions.push(
      AdminBookingAction.CallOffWithFullRefund,
      AdminBookingAction.CallOffKeepingDeposit
    );
  }
  if (confirmed || s === BookingStatusType.ServiceStarted)
    actions.push(AdminBookingAction.Complete);
  if (confirmed && due) {
    actions.push(AdminBookingAction.CustomerNoShow, AdminBookingAction.ProviderNoShow);
  }
  return actions;
}

/** `POST /admin/bookings/{id}/action` — admin only. */
export async function adminBookingAction(
  id: number,
  action: AdminBookingActionValue,
  reason: string
): Promise<BookingDto> {
  return withResolvedAddresses(
    await apiJson<BookingDto>(`/admin/bookings/${id}/action`, {
      method: 'POST',
      body: { action, reason },
      fallback: 'Failed to change the booking.',
      context: 'adminBookingAction',
    })
  );
}
