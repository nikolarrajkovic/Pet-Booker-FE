import type { AddressDto, ServiceProviderDto } from './service-providers';
import type { ServiceDto } from './services';
import type { GeoPoint } from './geocoding';

/**
 * Where things are, as the location cards show them (`components/shared/LocationCard`): which
 * place, how precisely, and what the map must frame. Pure, so the privacy rule is tested
 * (`__tests__/placeMap.test.ts`).
 *
 * **The privacy rule.** Before a booking, a customer sees an exact pin only where the partner
 * chose to publish a place (the service's own address, or a business address) and the service
 * happens there. A service that comes to the customer, or that has only the partner's account
 * address (their home, standing in for a business address), shows an approximate area around it
 * and no street, the way accommodation sites show a home before it is booked. After a booking
 * both sides see exact places. The API applies the same rule (backend `IBrowsePrivacy`): to anyone
 * but an admin, the partner or a customer whose booking the partner accepted, an area arrives
 * with no street, no building details and its point snapped to a grid, so nothing here has to be
 * hidden; this decides how a place is drawn.
 */

export type PlacePrecision = 'exact' | 'area';

/** What a place is to the person reading the card; decides its pin colour and its label. */
export type PlaceRole = 'service' | 'business' | 'pickup' | 'dropoff';

export type MapPlace = {
  id: string;
  role: PlaceRole;
  address: AddressDto | null;
  /** Known coordinates; when null the card geocodes the address. */
  point: GeoPoint | null;
  precision: PlacePrecision;
};

/** How far an approximate area reaches, in metres: a neighbourhood, not a street. */
export const AREA_RADIUS_M = 700;

/** The pin colour of each role (brand green for the place itself, blue and amber for the trips). */
export const PLACE_COLORS: Record<PlaceRole, string> = {
  service: '#00C870',
  business: '#00C870',
  pickup: '#2563EB',
  dropoff: '#D97706',
};

/** `ServiceDetails.Venue`: where a service takes place. */
export const Venue = { AtProvider: 0, AtCustomer: 1, Either: 2 } as const;

/** `ServiceProviderType` values of services that travel by nature: a walk, a pet taxi. */
const MOBILE_TYPES = new Set([1 /* Walker */, 5 /* Transporter */]);

/**
 * Whether the customer goes to the place (`'place'`: a pet hotel, boarding, grooming at their
 * salon) or the partner comes to them (`'mobile'`: a walk, a pet taxi, a sitter at the customer's
 * home). A place is the point of the service page's map, shown first; for a mobile service its
 * location says little about the service, so its page gives one line and the partner's page
 * carries the map as general information about them (owner, 2026-12-14).
 */
export function serviceLocationRole(svc: ServiceDto): 'place' | 'mobile' {
  if (svc.details?.venue === Venue.AtCustomer) return 'mobile';
  if (svc.details?.venue === Venue.Either) return 'place';
  return svc.type != null && MOBILE_TYPES.has(svc.type) ? 'mobile' : 'place';
}

function pointOf(a?: AddressDto | null): GeoPoint | null {
  const p = a?.location;
  return p?.latitude != null && p?.longitude != null
    ? { latitude: p.latitude, longitude: p.longitude }
    : null;
}

/**
 * Where a service is, for its page. `provider` is the partner's record, read beside the service;
 * until it arrives an inherited address can't be told apart from the partner's home, so it is
 * shown as an area (never more than the rule allows while loading).
 */
export function servicePlace(
  svc: ServiceDto,
  provider?: ServiceProviderDto | null
): MapPlace | null {
  const own = svc.address ?? null;
  const address = svc.effectiveAddress ?? own ?? provider?.effectiveAddress ?? provider?.address;
  const point = svc.mapLocation ?? pointOf(address) ?? null;
  if (!address && !point) return null;
  const isOwn = !!own && svc.isAddressInherited !== true;
  const isBusiness = !isOwn && !!provider?.address && provider.isAddressInherited !== true;
  const published = isOwn || isBusiness;
  const comesToYou = serviceLocationRole(svc) === 'mobile';
  return {
    id: `service-${svc.id ?? 0}`,
    role: 'service',
    address: address ?? null,
    point,
    precision: published && !comesToYou ? 'exact' : 'area',
  };
}

/** Where a partner is, for their page: their business address, else an area around their home. */
export function providerPlace(provider: ServiceProviderDto): MapPlace | null {
  const business = provider.isAddressInherited === true ? null : (provider.address ?? null);
  const address = business ?? provider.effectiveAddress ?? null;
  const point = pointOf(address);
  if (!address && !point) return null;
  return {
    id: `provider-${provider.id ?? 0}`,
    role: 'business',
    address,
    point,
    precision: business ? 'exact' : 'area',
  };
}

/** An exact place (a booking's places, an admin's view, a partner's own preview). */
export function exactPlace(
  id: string,
  role: PlaceRole,
  address?: AddressDto | null
): MapPlace | null {
  if (!address) return null;
  return { id, role, address, point: pointOf(address), precision: 'exact' };
}

/** "11000 Beograd": what an approximate area is called. Never the street. */
export function areaName(address?: AddressDto | null): string {
  return [address?.postalCode, address?.city].filter(Boolean).join(' ').trim();
}

function seedOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * The centre an area is drawn around: the place moved up to 40 % of the radius in a direction
 * fixed by its id, so the circle never centres on someone's door, and the same place always draws
 * the same circle (a circle that moved on every visit could be averaged back to the door).
 */
export function areaCenter(point: GeoPoint, id: string): GeoPoint {
  const seed = seedOf(id);
  const angle = ((seed % 360) * Math.PI) / 180;
  const metres = AREA_RADIUS_M * (0.2 + ((seed >> 9) % 20) / 100);
  const dLat = (metres * Math.cos(angle)) / 111320;
  const dLng = (metres * Math.sin(angle)) / (111320 * Math.cos((point.latitude * Math.PI) / 180));
  return { latitude: point.latitude + dLat, longitude: point.longitude + dLng };
}

/** The corners of a circle's box: what a map must frame to show the whole area. */
export function areaBounds(center: GeoPoint, radiusMeters: number): GeoPoint[] {
  const dLat = radiusMeters / 111320;
  const dLng = radiusMeters / (111320 * Math.cos((center.latitude * Math.PI) / 180));
  return [
    { latitude: center.latitude - dLat, longitude: center.longitude - dLng },
    { latitude: center.latitude + dLat, longitude: center.longitude + dLng },
  ];
}

/** A place with its coordinates resolved, as a map draws it. */
export type DrawnPlace = MapPlace & { point: GeoPoint };

/** What the map draws for these places: pins for exact ones, circles for areas. */
export function mapShapes(places: DrawnPlace[]) {
  const pins = places
    .filter((p) => p.precision === 'exact')
    .map((p) => ({ id: p.id, point: p.point, color: PLACE_COLORS[p.role] }));
  const areas = places
    .filter((p) => p.precision === 'area')
    .map((p) => ({
      id: p.id,
      center: areaCenter(p.point, p.id),
      radiusMeters: AREA_RADIUS_M,
      color: PLACE_COLORS[p.role],
    }));
  const frame = [
    ...pins.map((p) => p.point),
    ...areas.flatMap((a) => areaBounds(a.center, a.radiusMeters)),
  ];
  return { pins, areas, frame };
}
