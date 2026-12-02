import { getPathFromState, getStateFromPath } from '@react-navigation/native';
import { linking } from '../navigation/linking';
import { isGuestPath } from '../navigation/pendingDeepLink';

/** Every health URL and the screen it opens (backend docs/community/health-records.md §6.1). */

const config = linking.config!;

const stack = (name: string, params?: object) => ({
  index: 1,
  routes: [{ name: 'MainTabs' }, { name, params }],
});

describe('health record URLs', () => {
  it.each([
    ['/community/health', 'HealthRecords', undefined],
    ['/pets/4/health', 'PetHealth', { petId: 4 }],
    ['/pets/4/health/12', 'PetHealthRecordDetail', { petId: 4, recordId: 12 }],
  ])('%s opens %s', (path, name, params) => {
    const state = getStateFromPath(path.slice(1), config) as any;
    const route = state.routes[state.routes.length - 1];
    expect(route.name).toBe(name);
    if (params) expect(route.params).toEqual(params);
    expect(getPathFromState(stack(name, params) as any, config)).toBe(path);
  });

  it("keeps a record's head start out of the address", () => {
    const record = { id: 12, petId: 4, type: 2, occurredOn: '2026-11-01' };
    const path = getPathFromState(
      stack('PetHealthRecordDetail', { petId: 4, recordId: 12, record }) as any,
      config
    );
    expect(path).toBe('/pets/4/health/12');
  });

  it('holds every health address for a guest until they sign in', () => {
    for (const path of ['community/health', 'pets/4/health', 'pets/4/health/12']) {
      expect(isGuestPath(path)).toBe(false);
    }
  });
});
