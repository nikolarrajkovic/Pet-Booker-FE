import {
  apiJson,
  apiList,
  apiPage,
  apiVoid,
  type ApiRequestOptions,
  type PagedResult,
} from './http';
import { declaredWriteCurrency } from './currency';
import type { AddressDto } from './service-providers';
import type { ReviewDto } from './reviews';
import { DiscountType, type ServiceDiscountDto } from './service-discounts';

// One already-booked slot embedded on the service read DTO (ServiceReadDto.
// upcomingBookings) — the provider's upcoming bookings for this service, enough
// to compute slot availability without a separate getBookings call.
export type ServiceBookedSlotReadDto = {
  bookingFrom: string; // ISO date-time
  bookingTo: string; // ISO date-time
  state: number; // BookingState
};

// Per-day working-hours window for a service (NEW in the schedules API).
// day is .NET DayOfWeek: 0=Sunday … 6=Saturday. from/to are "HH:mm:ss" times.
export type ServiceScheduleDto = {
  id?: number | null;
  serviceId: number;
  day: number;
  from: string;
  to: string;
};

// Duration/price variant of a service ("30 minutes / $20", "1 hour / $35").
// Managed via /api/service-pricing-options (see services/service-pricing-options.ts);
// embedded read-only on the service GET as `pricingOptions[]`. A service with a
// non-empty list REQUIRES every booking to pick one (booking sends
// pricingOptionId + bookingFrom; the server derives bookingTo and basePrice from
// the option). An empty list keeps the classic free-range from/to booking.
export type ServicePricingOptionDto = {
  id?: number | null;
  serviceId: number;
  name: string;
  description?: string | null;
  durationMinutes: number;
  price: number;
  /**
   * Currency `price` is in — read: what the server converted it to; write (standalone
   * CRUD only): what it's declared as. Stamped by service-pricing-options.ts. Nested on
   * a service write the root's currency governs and this is ignored.
   */
  currency?: string | null;
};

// Per-weight-bracket food pricing (PetWeightBracket: 0=Small, 1=Medium, 2=Large)
export type ServiceFoodPricingDto = {
  weightBracket: number;
  pricePerDay: number;
};

// Distance-based price carried by a PerDistance additional service. The charge is
// `baseFee` plus `perKmFee` per km beyond `freeDistanceKm`, capped at `maxDistanceKm`.
// The server applies this formula authoritatively — do NOT reimplement it client-side;
// ask POST /api/bookings/quote (services/booking-quote.ts) for a price.
export type LocationBasedPriceDto = {
  baseFee: number;
  perKmFee: number;
  freeDistanceKm?: number | null;
  maxDistanceKm?: number | null;
};

/** How an additional service bills. 0 = Flat (uses `price`), 1 = PerDistance (uses `distancePrice`). */
export const AdditionalServiceChargeType = { Flat: 0, PerDistance: 1 } as const;

/**
 * Which journey a PerDistance additional service performs, and therefore which of the
 * booking's two measured legs it bills. A booking can name a pickup address and a
 * different drop-off address, so collecting the pet and returning it are separate
 * routes with separate distances.
 */
export const DistanceLeg = { Pickup: 0, DropOff: 1, RoundTrip: 2 } as const;

/**
 * What an extra is, from the preset list (backend `AdditionalServiceKind`, feedback 2026-10-26):
 * partners choose one rather than typing a name, and every screen shows its translation
 * (`addonLabel`). FLAGS, so a filter can ask for several in one value; one extra is exactly one
 * kind, and `None` is only the empty filter.
 */
export const AdditionalServiceKind = {
  None: 0,
  Pickup: 1,
  DropOff: 2,
  PetTaxi: 4,
  ExtraWalk: 8,
  ExtraPlaytime: 16,
  Treats: 32,
  Medication: 64,
  SpecialNeedsCare: 128,
  Bath: 256,
  Brushing: 512,
  NailTrim: 1024,
  EarCleaning: 2048,
  TeethCleaning: 4096,
  PhotoUpdates: 8192,
} as const;

/** Every kind a partner can offer, in the order the apps list them. */
export const ADDITIONAL_SERVICE_KINDS: number[] = Object.values(AdditionalServiceKind).filter(
  (k) => k !== AdditionalServiceKind.None
);

/**
 * One optional extra a service offers — an open-ended catalog, not the three fixed
 * flags this replaced. Writable nested on the service POST/PUT as
 * `additionalServices` (upsert by id: known ids update in place, id-less items are
 * created, omitted rows are removed) or standalone via /api/service-additional-services.
 *
 * `kind` says what it is (the server names it after its kind). `chargeType` decides which
 * price field applies, and the two must agree — a PerDistance entry (a pickup, drop-off or
 * pet taxi only) needs `distancePrice`, a Flat one doesn't (the API 422s the mismatch). The
 * trip a per-distance extra bills follows from its kind, so `distanceLeg` need not be sent.
 */
export type AdditionalServiceDto = {
  id?: number | null;
  serviceId?: number;
  /** AdditionalServiceKind — exactly one value from the preset list. */
  kind: number;
  description?: string | null;
  chargeType: number;
  /** Flat surcharge. Only meaningful when chargeType is Flat. */
  price?: number;
  /** Per-km price. Required when chargeType is PerDistance. */
  distancePrice?: LocationBasedPriceDto | null;
  /** READ: the trip a PerDistance extra bills — see DistanceLeg. Follows from `kind`. */
  distanceLeg?: number | null;
  /** Deactivate to stop offering it on new bookings without deleting it. */
  isActive?: boolean;
  /** Read-only: currency the amounts are expressed in. */
  currency?: string | null;
};

/**
 * Whether booking this service asks for a deposit. Mirrors `ServicePricing.CalculateDeposit`: a
 * percent of the total when percent escrow is on, else the flat escrow amount.
 */
export function serviceAsksDeposit(service: Pick<ServiceDto, 'pricing'>): boolean {
  const p = service.pricing;
  if (!p) return false;
  return p.isEscrowPercentEnabled && p.escrowPercent != null
    ? p.escrowPercent > 0
    : (p.escrowAmount ?? 0) > 0;
}

/**
 * The deposit one booking of this service asks, for a bill of `bookingTotal`. Mirrors
 * `ServicePricing.CalculateDeposit`: a share of the total when percent escrow is on, else the
 * flat amount; never more than the bill. An estimate for the checkout, which the server's own
 * figure (`depositAmount` on the booking) replaces once it exists.
 */
export function serviceDeposit(service: Pick<ServiceDto, 'pricing'>, bookingTotal: number): number {
  const p = service.pricing;
  if (!p || bookingTotal <= 0) return 0;
  const deposit =
    p.isEscrowPercentEnabled && p.escrowPercent != null
      ? (bookingTotal * p.escrowPercent) / 100
      : (p.escrowAmount ?? 0);
  return Math.min(Math.max(deposit, 0), bookingTotal);
}

/**
 * What a card says under a service's name: its kind and whose it is ("Walker · Belgrade Pet
 * Walkers"). The partner is left out when the service is named after them.
 */
export function serviceByline(
  typeLabel: string,
  service: Pick<ServiceDto, 'name' | 'serviceProviderName'>
): string {
  const partner = service.serviceProviderName?.trim() ?? '';
  const named = partner && partner.toLowerCase() !== (service.name ?? '').trim().toLowerCase();
  return [typeLabel, named ? partner : ''].filter(Boolean).join(' · ');
}

export type ServiceDto = {
  id?: number | null;
  serviceProviderId: number;
  /**
   * The currency EVERY money field on this aggregate is expressed in — `pricing.basePrice`,
   * `price`, the pricing options, the discounts and the add-on amounts. It means different
   * things by direction (BACKEND_GAPS S8 resolved; verified live 2026-08-05).
   *
   * READ: what the server converted the amounts INTO, which is the caller's
   * `preferredCurrency`, not some property of the service (storage is always RSD). A EUR
   * viewer and an RSD viewer get different numbers off the same row — so always render
   * through `formatMoney(amount, currency)` rather than assuming a symbol.
   *
   * WRITE: what the amounts in this payload are DECLARED to be, which the server converts
   * from before storing. Omitting it means RSD — so a form filled from a EUR read must
   * say `currency: "EUR"` or its prices get rescaled. `createService`/`updateService`
   * stamp it for you (see `declaredWriteCurrency`); don't rely on callers remembering.
   *
   * The root governs the whole aggregate: nested `additionalServices`, `pricingOptions`
   * and `discounts` are converted with it and must NOT declare their own.
   */
  currency?: string | null;
  /**
   * The partner's name (READ). A card named only the service ("Evening walk"), and a customer
   * choosing between three of those could not tell whose they were without opening each.
   */
  serviceProviderName?: string | null;
  // NOTE: a service read carries NO provider record — only `serviceProviderId` above.
  // (Bookings and reviews embed a slim provider; the service does not.) A screen that
  // needs the provider's name/photo/address calls getServiceProvider(serviceProviderId)
  // — see ServiceDetailScreen.
  name?: string | null;
  // Long description — the write field (GET also mirrors it as `about`).
  description?: string | null;
  // ServiceProviderType enum (0=Sitter,1=Walker,2=Boarder,3=PetHotel,4=Groomer)
  type?: number | null;
  isActive?: boolean | null;
  /**
   * Server-computed (read only): false when the service is paused or has no working hours, so
   * nothing can be booked. Search lists those last; show them as unavailable, never "Book Now".
   */
  isBookable?: boolean;
  /** Not bookable because an admin paused the provider (rather than missing working hours). */
  isProviderPaused?: boolean;
  // Pricing/escrow live ONLY under `pricing` on the wire (the old top-level
  // basePrice/escrow* fields were removed from the API). Add-on money is NOT here —
  // each optional extra is its own `additionalServices` entry with its own price.
  pricing?: {
    basePrice: number;
    // PricingUnit enum (0–3); keep the server's value when round-tripping
    unit?: number;
    isEscrowPercentEnabled: boolean;
    escrowPercent?: number | null;
    escrowAmount: number;
  };
  // The optional extras this service offers. Nullable on write: omit to leave the
  // catalog untouched; send an array to make it the desired full set (upsert by id).
  // Read-only on GET as the full list.
  additionalServices?: AdditionalServiceDto[] | null;
  details?: {
    supportsLiveTracking: boolean;
    // Which pets this service takes — PetSpeciesType FLAGS (127 = All). Declared per service on
    // the service form (a partner may price dog and cat boarding apart). The API refuses 0 (None)
    // and refuses a booking for a pet the service doesn't take.
    acceptedSpecies?: number;
    minWeightKg?: number | null;
    maxWeightKg?: number | null;
    minDurationMinutes?: number | null;
    maxDurationMinutes?: number | null;
    leadTimeHours?: number | null;
    // Capacity: how many bookings may overlap the same time window
    maxConcurrentBookings?: number | null;
    foodPricings?: ServiceFoodPricingDto[] | null;
    /** AcceptedPayments flags: 1 card, 2 cash, 3 both. Cash skips the deposit. */
    acceptedPayments?: number;
    /** ServiceVenue: 0 at the partner's, 1 at the customer's (a booking names where), 2 either. */
    venue?: number;
  };
  // Per-day working hours (managed via /api/service-schedules; embedded on GET)
  schedules?: ServiceScheduleDto[] | null;
  // Duration/price variants (managed via /api/service-pricing-options; embedded
  // on GET). Non-empty → bookings must pick one; empty → classic booking.
  pricingOptions?: ServicePricingOptionDto[] | null;
  // The service's OWN location — null when it uses its provider's. WRITABLE: a newly picked
  // address goes inline as `id: 0` (the server updates the service's row in place, or creates
  // one; it never links a row by id), and `null` on PUT removes the override so the service is
  // where its provider is again. Display reads `effectiveAddress`.
  address?: AddressDto | null;
  // Where the service is (read-only): `address`, else the provider's business address, else the
  // provider's account address. `isAddressInherited` is true when it is not the service's own.
  effectiveAddress?: AddressDto | null;
  isAddressInherited?: boolean;
  // Read-only fields the API computes and returns on GET (not sent on create):
  imageUrl?: string | null;
  basicServiceName?: string | null; // human label for the service type, e.g. "Walker"
  rating?: number | null; // service-level average rating
  totalRatingNumber?: number | null; // service-level review count
  distanceFromMyLocationKm?: number | null;
  // Where to pin the service on a map: its own address's coordinates, else its provider's (the
  // rule near-me ranks by). Most services have no address of their own, so `address.location`
  // alone left them without a pin. Null only when neither address is geocoded.
  mapLocation?: { latitude: number; longitude: number } | null;
  price?: number | null; // effective price after any applied discount
  appliedDiscountType?: number | null;
  appliedDiscountAmount?: number | null;
  about?: string | null; // read-only mirror of description
  photos?: {
    id?: number | null;
    alt?: string | null;
    name?: string | null;
    src?: string | null;
    fileUploadId?: number | null;
    isSelected: boolean;
  }[];
  // Read-only includes the service GET now embeds:
  reviewCount?: number; // number of reviews backing `rating`
  reviews?: ReviewDto[]; // embedded reviews (may include all statuses — public screens still filter by approvalStatus)
  upcomingBookings?: ServiceBookedSlotReadDto[]; // booked slots for availability
  /** Bookings this service has taken on (accepted, under way, completed). Sent to its own
   *  partner and admins only; null/absent for anyone else. */
  bookingCount?: number | null;
  // Every discount configured on the service, live or not — the raw rows behind the resolved
  // `appliedDiscountType`/`appliedDiscountAmount` above. Prefer those two for DISPLAY (the server
  // has already decided which promotion is active); read this when you need the configuration
  // itself, e.g. the partner's promotions list. Present on the service list and detail responses
  // and on the Home rails, so a screen showing a partner's offers never needs a second request.
  discounts?: ServiceDiscountDto[];
};

/**
 * Display-side mirror of the server's discount math for a pricing option
 * (Domain/ServicePricing.ApplyDiscount): the service GET exposes the active
 * discount as appliedDiscountType/appliedDiscountAmount, and the server applies
 * it to the chosen option's price when the booking is created. Percent →
 * price * (1 - amount/100); Fixed → max(0, price - amount). No active discount
 * (amount null) → the option price unchanged.
 */
export function effectiveOptionPrice(svc: ServiceDto, option: ServicePricingOptionDto): number {
  const amount = svc.appliedDiscountAmount;
  if (amount == null) return option.price;
  if (svc.appliedDiscountType === DiscountType.Percent) {
    return Math.max(0, option.price - (option.price * amount) / 100);
  }
  return Math.max(0, option.price - amount);
}

/**
 * The lowest price a caller can actually be charged for this service — what "from X" must show.
 *
 * A service with pricing options has no purchasable base price: the booker MUST pick an option,
 * and the options can sit either side of `pricing.basePrice`. Showing the base price on a card
 * therefore quoted a number nobody could pay, and disagreed with the detail screen (which does
 * take the cheapest option) — a 3500 RSD service whose cheapest bookable option was 3000.
 *
 * Option-less services keep the classic single price: `price` is the base with any live
 * promotion already applied by the server, so it is preferred over `pricing.basePrice`.
 */
/** How a service's base price is counted — Domain.PricingUnit. */
export const PricingUnit = { PerVisit: 0, PerHour: 1, PerDay: 2, PerNight: 3 } as const;
export type PricingUnitValue = (typeof PricingUnit)[keyof typeof PricingUnit];

/**
 * The unit a booking of this service is priced in: its `pricing.unit`, except that a service with
 * pricing options prices each option as a whole (the server ignores the unit there).
 */
export function serviceUnit(
  svc?: Pick<ServiceDto, 'pricing' | 'pricingOptions'> | null
): PricingUnitValue {
  if (!svc || (svc.pricingOptions?.length ?? 0) > 0) return PricingUnit.PerVisit;
  const unit = svc.pricing?.unit ?? 0;
  return unit === 1 || unit === 2 || unit === 3 ? unit : PricingUnit.PerVisit;
}

/**
 * How many units a booking from `from` to `to` is — the client's copy of the server's
 * `ServicePricing.UnitsFor`, for the figure shown before the quote arrives (the quote is the bill):
 * per hour rounded up to the half hour, per day in whole 24-hour days, per night as midnights
 * crossed (at least one).
 */
export function unitsFor(unit: number, from: Date, to: Date): number {
  const minutes = (to.getTime() - from.getTime()) / 60000;
  if (minutes <= 0) return 1;
  switch (unit) {
    case PricingUnit.PerHour:
      return Math.max(0.5, Math.ceil(minutes / 30) / 2);
    case PricingUnit.PerDay:
      return Math.max(1, Math.ceil(minutes / (24 * 60)));
    case PricingUnit.PerNight: {
      const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
      const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
      return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
    }
    default:
      return 1;
  }
}

const PRICE_SUFFIX_KEYS = {
  [PricingUnit.PerHour]: 'durations.suffixHour',
  [PricingUnit.PerDay]: 'durations.suffixDay',
  [PricingUnit.PerNight]: 'durations.suffixNight',
} as const;

/**
 * " /hour", " /day", " /night" after the price of a service priced that way; empty for one priced
 * per visit or by option. Every place a service's price is shown appends it, so 1,500 a night never
 * reads as 1,500 for the stay.
 */
export function priceSuffix(
  t: (key: any) => string,
  svc?: Pick<ServiceDto, 'pricing' | 'pricingOptions'> | null
): string {
  const unit = serviceUnit(svc);
  return unit === PricingUnit.PerVisit ? '' : ` ${t(PRICE_SUFFIX_KEYS[unit])}`;
}

export function serviceFromPrice(svc: ServiceDto): number {
  const options = svc.pricingOptions ?? [];
  if (options.length > 0) {
    return Math.min(...options.map((o) => effectiveOptionPrice(svc, o)));
  }
  return svc.price ?? svc.pricing?.basePrice ?? 0;
}

/**
 * The pre-discount figure to strike through next to {@link serviceFromPrice}, or null when there
 * is no promotion to show. Mirrors the "from" price: with options it is the cheapest option's own
 * list price, so the struck-through number and the live one describe the same option.
 */
export function serviceFromBasePrice(svc: ServiceDto): number | null {
  const options = svc.pricingOptions ?? [];
  if (options.length > 0) {
    const cheapest = options.reduce((min, o) =>
      effectiveOptionPrice(svc, o) < effectiveOptionPrice(svc, min) ? o : min
    );
    const effective = effectiveOptionPrice(svc, cheapest);
    return cheapest.price > effective ? cheapest.price : null;
  }
  const base = svc.pricing?.basePrice ?? null;
  const price = svc.price ?? base ?? 0;
  return base != null && base > price ? base : null;
}

/**
 * The currency a service's amounts are in, or `undefined` when the record doesn't say.
 *
 * Kept as a function rather than inlining `svc.currency` so the fallback stays in one place:
 * `undefined` is a valid answer — `formatMoney` then falls back to the viewer's display
 * preference, which is all the app can honestly claim.
 */
export function serviceCurrency(svc?: ServiceDto | null): string | undefined {
  return svc?.currency ?? undefined;
}

/**
 * Row order for a service search (`SortBy`). Mirrors the backend `ServiceSortBy`.
 *
 * `Default` is the historical id order — every sort is total (each ends on the service id), which
 * is what keeps a list that pages as you scroll from repeating or skipping rows.
 */
/**
 * Parts of the day, as the search's `TimesOfDay` FLAGS (backend `DayPeriods`): morning is before
 * 12:00, afternoon 12:00–17:00, evening from 17:00, night = hours past 22:00 or running past
 * midnight (overnight windows, counted on the day they start).
 */
export const DayPeriod = { Morning: 1, Afternoon: 2, Evening: 4, Night: 8 } as const;
export type DayPeriodValue = (typeof DayPeriod)[keyof typeof DayPeriod];

export const ServiceSortBy = {
  Default: 0,
  PriceAsc: 1,
  PriceDesc: 2,
  RatingDesc: 3,
  MostReviewed: 4,
  Newest: 5,
  /** Most booked: bookings a partner took on, not requests nobody answered. */
  Popularity: 6,
  /**
   * "Our top picks", the browse default: nearest first when the place is known (`latitude`/
   * `longitude`, else the signed-in user's saved address), otherwise best rated (an average that
   * needs a record of reviews to rank high), unrated newest last.
   */
  Recommended: 7,
  /** Nearest first to the place; services with no known location last. */
  Nearest: 8,
} as const;

export type ServiceSortByValue = (typeof ServiceSortBy)[keyof typeof ServiceSortBy];

export type GetServicesParams = {
  serviceProviderId?: number;
  /** The service's own name only. For a search box use `query`. */
  name?: string;
  /**
   * Free text, as typed into a search box: the service's name, its provider's name, or its type
   * as the reader sees it ("walk" → walkers). Matched by the server over the whole catalogue.
   */
  query?: string;
  // ServiceProviderType filter on the service's own `type`
  type?: number;
  /** ServiceProviderType filter on the owning PROVIDER's type (distinct from `type` above). */
  providerType?: number;
  isActive?: boolean;

  /**
   * Browse filters — applied by the SERVER, across the whole result set.
   *
   * The catalogue list pages itself as the user scrolls, and a filter applied in the client can
   * only narrow the rows already fetched: a narrow filter showed whatever matched inside page one
   * and the result count described that subset rather than the search. Everything below is
   * therefore a query parameter, not a `.filter()` — see the search screen.
   */

  /** Multi-select counterpart of `type`. Matches any of the given ServiceProviderType values. */
  types?: number[];
  /**
   * Price bounds, on the price the user is SHOWN (after any live promotion) and in the currency
   * they are shown it in — pass `priceCurrency` alongside, or the server reads them as RSD and
   * the filter silently excludes almost everything.
   */
  minPrice?: number;
  maxPrice?: number;
  priceCurrency?: string;
  /** Minimum average rating. Services with no reviews are excluded, not treated as zero. */
  minRating?: number;
  /** PetSpeciesType FLAGS, OR-ed together. A service matches if it accepts ANY of them. */
  acceptedSpecies?: number;
  /** `AdditionalServiceKind` FLAGS OR-ed: kinds of extra the service must offer — ALL of them. */
  additionalServiceKinds?: number;
  /** True → only services with a promotion running right now. */
  onSaleOnly?: boolean;
  /** Row order. See `ServiceSortBy`. */
  sortBy?: ServiceSortByValue;
  /**
   * A day ("YYYY-MM-DD", from `formatDateOnly`): services whose working hours include that
   * weekday. A schedule match, not a capacity check — the booking calendar shows what is free.
   */
  availableOn?: string;
  /** `DayPeriod` FLAGS OR-ed: services with working hours overlapping any of those parts of the day. */
  timesOfDay?: number;
  /**
   * The customer's chosen place (current position, home, or a point on the map). Orders
   * `Nearest`/`Recommended` and fills each row's `distanceFromMyLocationKm`.
   */
  latitude?: number;
  longitude?: number;

  /**
   * Add-on filters. These replaced the fixed `IsProvidingPickup`/`IsProvidingReturn`/
   * `IsProvidingSpecialNeeds` trio when the three built-in add-ons became the open-ended
   * `additionalServices` catalog — a catalog can't be filtered by three fixed booleans.
   *
   * The old names were still being sent until 2026-08-10 and were silently ignored (unknown
   * query params bind to nothing), so a filtered search quietly returned everything.
   */
  hasAdditionalServices?: boolean;
  page?: number;
  perPage?: number;
};

/** Shared request options for the two list shapes below — one place for the filter names. */
function servicesRequest(params?: GetServicesParams): ApiRequestOptions {
  return {
    query: {
      ServiceProviderId: params?.serviceProviderId,
      Name: params?.name,
      Query: params?.query,
      Type: params?.type,
      IsActive: params?.isActive,
      ProviderType: params?.providerType,
      HasAdditionalServices: params?.hasAdditionalServices,
      // Arrays go out as one repeated key each (`Types=1&Types=2`) — see buildQuery.
      Types: params?.types?.length ? params.types : undefined,
      MinPrice: params?.minPrice,
      MaxPrice: params?.maxPrice,
      PriceCurrency: params?.priceCurrency,
      MinRating: params?.minRating,
      AcceptedSpecies: params?.acceptedSpecies,
      AdditionalServiceKinds: params?.additionalServiceKinds || undefined,
      OnSaleOnly: params?.onSaleOnly,
      SortBy: params?.sortBy,
      AvailableOn: params?.availableOn,
      // 0 = no part of the day chosen: leave the filter off rather than ask for "None".
      TimesOfDay: params?.timesOfDay || undefined,
      Latitude: params?.latitude,
      Longitude: params?.longitude,
      Page: params?.page ?? 1,
      PerPage: params?.perPage ?? 50,
    },
    fallback: 'Failed to load services.',
    context: 'getServices',
  };
}

export function getServices(params?: GetServicesParams): Promise<ServiceDto[]> {
  return apiList<ServiceDto>('/api/services', servicesRequest(params));
}

/** One page of services, with the counts needed to fetch the next — for `usePagedList`. */
export function getServicesPage(params?: GetServicesParams): Promise<PagedResult<ServiceDto>> {
  return apiPage<ServiceDto>('/api/services', servicesRequest(params));
}

/** What the browse filters can offer over the bookable catalogue (`GET /api/services/facets`). */
export type ServiceFacets = {
  /** The highest base price, in the caller's display currency (`currency`). 0 when there is none. */
  maxPrice: number;
  currency: string;
  /** The kinds of the active extras on offer (`AdditionalServiceKind`), in the preset order. */
  additionalServiceKinds: number[];
};

/**
 * The slider ceiling and the add-on chips, for the whole catalogue or the given service types.
 * Replaces sampling 100 full services sorted most-expensive-first (~190 KB per Search visit),
 * which also missed every extra offered only by cheaper services.
 */
export function getServiceFacets(types?: number[]): Promise<ServiceFacets> {
  return apiJson<ServiceFacets>('/api/services/facets', {
    query: { Types: types?.length ? types : undefined },
    fallback: 'Failed to load the filter options.',
    context: 'getServiceFacets',
  });
}

export function getService(id: number): Promise<ServiceDto> {
  return apiJson<ServiceDto>(`/api/services/${id}`, {
    fallback: 'Failed to load service.',
    context: 'getService',
  });
}

/**
 * Declares which currency the payload's amounts are in, so the server converts them to
 * storage instead of assuming RSD. Stamped here rather than at the call sites: every
 * money field on the aggregate is affected, and a forgotten declaration doesn't fail —
 * it silently rescales the provider's prices. See `declaredWriteCurrency`.
 */
function withDeclaredCurrency<T extends { currency?: string | null }>(service: T): T {
  return { ...service, currency: declaredWriteCurrency(service.currency) };
}

export function createService(service: Omit<ServiceDto, 'id'>): Promise<ServiceDto> {
  return apiJson<ServiceDto>('/api/services', {
    method: 'POST',
    body: withDeclaredCurrency(service),
    fallback: 'Failed to create service.',
    context: 'createService',
  });
}

export function updateService(id: number, service: ServiceDto): Promise<ServiceDto> {
  return apiJson<ServiceDto>(`/api/services/${id}`, {
    method: 'PUT',
    body: withDeclaredCurrency(service),
    fallback: 'Failed to update service.',
    context: 'updateService',
  });
}

export function deleteService(id: number): Promise<void> {
  return apiVoid(`/api/services/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete service.',
    context: 'deleteService',
  });
}

// One bookable window for a given day — derived server-side from the service's
// schedules, with the capacity left after the provider's existing bookings.
// from/to are "HH:mm:ss" (same shape as ServiceScheduleDto).
export type AvailabilityWindowDto = {
  from: string;
  to: string;
  remainingCapacity: number;
};

export type ServiceAvailabilityDayDto = {
  date: string; // "YYYY-MM-DD"
  windows: AvailabilityWindowDto[];
  /** The partner took the day off (time off): no windows, and nothing can be booked. */
  isClosed?: boolean;
};

export type ServiceAvailabilityDto = {
  serviceId: number;
  days: ServiceAvailabilityDayDto[];
};

/**
 * GET /api/services/{id}/availability?from=&to= — schedule-driven bookable windows for a date
 * range, one entry per day. Preferred over deriving slot windows from the embedded
 * `service.schedules`: the server already factors in the provider's bookings (per-window
 * `remainingCapacity`).
 *
 * Contract (verified live 2026-08-10):
 * - `from`/`to` MUST be date-only ("YYYY-MM-DD") — full ISO datetimes are rejected.
 * - the range may span at most **31 days**, and `to` must not precede `from` (422 either way,
 *   with `details[]` naming `To`). A calendar month is the largest useful ask and fits.
 * - an unknown service id answers **404** (it used to be a 422 — it is a GET-by-id, not
 *   malformed input), so a dead link reads as "not found" rather than "bad request".
 * - readable by providers as well as bookers, so a partner screen can show its own free/busy.
 */
export function getServiceAvailability(
  id: number,
  from: string,
  to: string
): Promise<ServiceAvailabilityDto> {
  return apiJson<ServiceAvailabilityDto>(`/api/services/${id}/availability`, {
    query: { from, to },
    fallback: 'Failed to load availability.',
    context: 'getServiceAvailability',
  });
}
