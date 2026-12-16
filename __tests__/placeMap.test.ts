/**
 * The location cards' rules (services/place-map.ts): which services put their map first, and how
 * much of a place a customer sees before booking. The privacy half is the point: an area must
 * never sit on someone's door, and a partner's home must never show as a pin.
 */
import {
  AREA_RADIUS_M,
  Venue,
  areaCenter,
  areaName,
  exactPlace,
  mapShapes,
  providerPlace,
  serviceLocationRole,
  servicePlace,
  type DrawnPlace,
} from '../services/place-map';
import { haversineKm } from '../services/distance';
import type { ServiceDto } from '../services/services';
import type { AddressDto, ServiceProviderDto } from '../services/service-providers';

const home: AddressDto = {
  line1: 'Kneza Miloša 10',
  postalCode: '11000',
  city: 'Beograd',
  location: { latitude: 44.8, longitude: 20.46 },
};
const salon: AddressDto = {
  line1: 'Bulevar oslobođenja 5',
  postalCode: '21000',
  city: 'Novi Sad',
  location: { latitude: 45.25, longitude: 19.84 },
};

const service = (over: Partial<ServiceDto>): ServiceDto =>
  ({ id: 7, serviceProviderId: 3, type: 3, ...over }) as ServiceDto;

describe('serviceLocationRole', () => {
  it('puts the map first where the pet goes to the place', () => {
    expect(serviceLocationRole(service({ type: 3 /* PetHotel */ }))).toBe('place');
    expect(serviceLocationRole(service({ type: 2 /* Boarder */ }))).toBe('place');
    expect(serviceLocationRole(service({ type: 4 /* Groomer */ }))).toBe('place');
  });

  it('gives a walk, a pet taxi, or anything that comes to you one line instead', () => {
    expect(serviceLocationRole(service({ type: 1 /* Walker */ }))).toBe('mobile');
    expect(serviceLocationRole(service({ type: 5 /* Transporter */ }))).toBe('mobile');
    expect(
      serviceLocationRole(service({ type: 4, details: { venue: Venue.AtCustomer } as any }))
    ).toBe('mobile');
  });

  it('treats "either place" as a place: the customer may go there', () => {
    expect(serviceLocationRole(service({ type: 1, details: { venue: Venue.Either } as any }))).toBe(
      'place'
    );
  });
});

describe('servicePlace', () => {
  it('pins the service’s own address', () => {
    const place = servicePlace(service({ address: salon, effectiveAddress: salon }), null);
    expect(place?.precision).toBe('exact');
    expect(place?.address).toBe(salon);
  });

  it('pins a business address the service inherits', () => {
    const provider = { address: salon, isAddressInherited: false } as ServiceProviderDto;
    const place = servicePlace(
      service({ isAddressInherited: true, effectiveAddress: salon }),
      provider
    );
    expect(place?.precision).toBe('exact');
  });

  it('shows only an area for the partner’s account address (their home)', () => {
    const provider = {
      address: null,
      effectiveAddress: home,
      isAddressInherited: true,
    } as ServiceProviderDto;
    const place = servicePlace(
      service({ isAddressInherited: true, effectiveAddress: home }),
      provider
    );
    expect(place?.precision).toBe('area');
  });

  it('shows an area while the partner record is still loading', () => {
    expect(
      servicePlace(service({ isAddressInherited: true, effectiveAddress: salon }), null)?.precision
    ).toBe('area');
  });

  it('shows an area for a service that comes to you, even at a business address', () => {
    const place = servicePlace(service({ type: 1, address: salon, effectiveAddress: salon }), null);
    expect(place?.precision).toBe('area');
  });

  it('prefers the server’s resolved map point', () => {
    const place = servicePlace(
      service({ address: salon, mapLocation: { latitude: 45.3, longitude: 19.9 } }),
      null
    );
    expect(place?.point).toEqual({ latitude: 45.3, longitude: 19.9 });
  });

  it('has nothing to show without an address or a point', () => {
    expect(servicePlace(service({}), null)).toBeNull();
  });
});

describe('providerPlace', () => {
  it('pins a business address', () => {
    const place = providerPlace({ id: 3, address: salon } as ServiceProviderDto);
    expect(place?.precision).toBe('exact');
  });

  it('shows an area when the account address stands in', () => {
    const place = providerPlace({
      id: 3,
      address: home,
      effectiveAddress: home,
      isAddressInherited: true,
    } as ServiceProviderDto);
    expect(place?.precision).toBe('area');
  });
});

describe('areas', () => {
  it('names the town, never the street', () => {
    expect(areaName(home)).toBe('11000 Beograd');
    expect(areaName(home)).not.toContain('Kneza');
  });

  it('never centres on the door, keeps it inside, and draws the same circle every time', () => {
    for (const id of ['service-1', 'service-2', 'provider-99', 'x']) {
      const center = areaCenter(home.location as any, id);
      const metres = haversineKm(center, home.location as any) * 1000;
      expect(metres).toBeGreaterThan(AREA_RADIUS_M * 0.15);
      expect(metres).toBeLessThan(AREA_RADIUS_M);
      expect(areaCenter(home.location as any, id)).toEqual(center);
    }
  });

  it('draws areas as circles and exact places as pins, and frames both', () => {
    const places: DrawnPlace[] = [
      { ...exactPlace('pickup', 'pickup', salon)!, point: salon.location as any },
      {
        id: 'service-7',
        role: 'service',
        address: home,
        point: home.location as any,
        precision: 'area',
      },
    ];
    const shapes = mapShapes(places);
    expect(shapes.pins.map((p) => p.id)).toEqual(['pickup']);
    expect(shapes.areas.map((a) => a.id)).toEqual(['service-7']);
    // The pin, plus the area's two corners.
    expect(shapes.frame).toHaveLength(3);
    expect(shapes.areas[0].center).not.toEqual(home.location);
  });
});

// What the API sends a stranger for a partner's home (backend IBrowsePrivacy, review 2026-12-16,
// T03): the town and postcode, no street, and the point snapped to a 0.005° grid.
describe('an area the server already coarsened', () => {
  const door = { latitude: 44.812345, longitude: 20.461234 };
  // The grid point furthest from a door: half a cell away on both axes.
  const snapped = { latitude: door.latitude + 0.0025, longitude: door.longitude + 0.0025 };
  const coarse: AddressDto = { line1: '', postalCode: '11000', city: 'Beograd', location: snapped };
  const partner = { id: 3, address: null, effectiveAddress: coarse, isAddressInherited: true };

  it('is drawn as an area named by its town', () => {
    const place = servicePlace(
      service({ effectiveAddress: coarse, isAddressInherited: true, mapLocation: snapped }),
      partner as ServiceProviderDto
    );
    expect(place?.precision).toBe('area');
    expect(areaName(place?.address)).toBe('11000 Beograd');
    expect(providerPlace(partner as ServiceProviderDto)?.precision).toBe('area');
  });

  it('still shades the real place, wherever the grid and the offset put the centre', () => {
    for (const id of ['service-1', 'service-7', 'provider-3', 'service-4821']) {
      const metres = haversineKm(areaCenter(snapped, id), door) * 1000;
      expect(metres).toBeLessThan(AREA_RADIUS_M);
    }
  });
});
