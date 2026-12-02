import {
  resolveServiceAddressForSave,
  uiToServiceDto,
  type WorkingHours,
} from '../screens/my-services-screen/serviceModel';
import { PetSpecies, isOfferedSpecies, speciesAccepted } from '../services/pets';
import type { AddressDto } from '../services/service-providers';

/**
 * Two things a partner now says per service: which pets it takes (so dog and cat boarding can be
 * priced apart) and, only when it differs, where it happens — otherwise it is where the partner's
 * business is. Both mirror rules the API enforces (Domain.PetSpeciesAcceptance and
 * Domain.ServiceLocation), so the app and the server can't disagree about them.
 */

const week = (): WorkingHours => {
  const h: WorkingHours = {};
  for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
    h[d] = { enabled: d === 'Monday', startTime: '09:00', endTime: '17:00' };
  }
  return h;
};

const form = {
  serviceProviderId: 7,
  serviceType: 'Boarder',
  serviceName: 'Cat boarding',
  description: 'd',
  pricingTiers: [{ duration: '', price: '1500' }],
  additionalServices: [],
  workingHours: week(),
  photos: [],
};

const saved: AddressDto = {
  id: 31,
  line1: 'Park Gate 5',
  city: 'Belgrade',
  state: '',
  postalCode: '11000',
  country: 'RS',
};

describe('which pets a service takes', () => {
  it('sends the species the partner picked', () => {
    const dto = uiToServiceDto({ ...form, acceptedSpecies: PetSpecies.Cat });
    expect(dto.details?.acceptedSpecies).toBe(PetSpecies.Cat);
  });

  it('replaces what was stored when the partner changes it', () => {
    const dto = uiToServiceDto(
      { ...form, acceptedSpecies: PetSpecies.Dog | PetSpecies.Cat },
      {
        id: 3,
        serviceProviderId: 7,
        name: 'x',
        details: { supportsLiveTracking: false, acceptedSpecies: PetSpecies.All },
      }
    );
    expect(dto.details?.acceptedSpecies).toBe(PetSpecies.Dog | PetSpecies.Cat);
  });

  it.each([
    [PetSpecies.Dog, PetSpecies.Cat, false],
    [PetSpecies.Dog | PetSpecies.Cat, PetSpecies.Cat, true],
    [PetSpecies.All, PetSpecies.Snake, true],
    // Unknown on either side is not a refusal, as on the server.
    [0, PetSpecies.Cat, true],
    [PetSpecies.Dog, null, true],
  ])('a service taking %i can be booked for a pet of %p: %p', (accepted, pet, expected) => {
    expect(speciesAccepted(accepted, pet)).toBe(expected);
  });
});

describe('where a service is', () => {
  it('keeps the saved address when nothing changed', () => {
    expect(resolveServiceAddressForSave(null, saved, false)).toBe(saved);
  });

  it('sends null to go back to the business location', () => {
    expect(resolveServiceAddressForSave(null, saved, true)).toBeNull();
  });

  it('sends a new pick inline as id 0, never linking another row by id', () => {
    // Even a pick that carries an id (e.g. one copied from another address) goes as a new value:
    // the server updates the service's own row or creates one.
    const picked = { ...saved, id: 99, line1: 'River Rd 1', state: '' };
    const sent = resolveServiceAddressForSave(picked, saved, false);
    // No made-up region: the backend no longer requires one (it used to be the city copied in).
    expect(sent).toMatchObject({ id: 0, line1: 'River Rd 1', state: '' });
  });

  it('a service without its own address sends none', () => {
    const dto = uiToServiceDto({
      ...form,
      acceptedSpecies: PetSpecies.Cat,
      address: resolveServiceAddressForSave(null, null, false),
    });
    expect(dto.address).toBeNull();
  });
});

// Fish is not offered for now (app review G11): no pet, service or filter can pick it, while the
// API keeps the value.
describe('offered species', () => {
  it('hides fish and offers every other species, Other included', () => {
    expect(isOfferedSpecies(PetSpecies.Fish)).toBe(false);
    for (const s of [
      PetSpecies.Dog,
      PetSpecies.Cat,
      PetSpecies.Parrot,
      PetSpecies.Turtle,
      PetSpecies.Snake,
      PetSpecies.Other,
    ]) {
      expect(isOfferedSpecies(s)).toBe(true);
    }
  });
});

// "Other" (64) joined the species with the Community plan, and All became 127 (backend
// docs/community/foundations.md §2.1): an all-species service takes an Other pet, a dogs-only one
// doesn't.
describe('the Other species', () => {
  it('is taken by an all-species service and refused by a dogs-only one', () => {
    expect(PetSpecies.All).toBe(127);
    expect(speciesAccepted(PetSpecies.All, PetSpecies.Other)).toBe(true);
    expect(speciesAccepted(PetSpecies.Dog, PetSpecies.Other)).toBe(false);
  });

  it('is taken by a service that kept the old "every named species" (63)', () => {
    // 63 is the six named species without Other: a partner who unticked Other.
    expect(speciesAccepted(63, PetSpecies.Other)).toBe(false);
    expect(speciesAccepted(63, PetSpecies.Dog)).toBe(true);
  });

  it('defaults a new service to every species', () => {
    const dto = uiToServiceDto({ ...form, acceptedSpecies: 0 });
    expect(dto.details?.acceptedSpecies).toBe(PetSpecies.All);
  });
});
