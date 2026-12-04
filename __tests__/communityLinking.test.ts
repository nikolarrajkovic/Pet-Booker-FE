import { getPathFromState, getStateFromPath } from '@react-navigation/native';
import { linking } from '../navigation/linking';

/**
 * Every Community URL and the route it opens (backend docs/community/foundations.md §6.5). Each
 * area's PRs add their pairs here; FE-C2 adds the hub.
 */

const config = linking.config!;

const PAIRS: { path: string; state: object }[] = [
  {
    path: '/community',
    state: { routes: [{ name: 'MainTabs', state: { routes: [{ name: 'Community' }] } }] },
  },
];

describe.each(PAIRS)('$path', ({ path, state }) => {
  it('opens its route', () => {
    const parsed = getStateFromPath(path.replace(/^\//, ''), config) as any;
    const tab = parsed.routes[0];
    const expected = (state as any).routes[0];
    expect(tab.name).toBe(expected.name);
    expect(tab.state.routes[0].name).toBe(expected.state.routes[0].name);
  });

  it('is the path of its route', () => {
    expect(getPathFromState(state as any, config)).toBe(path);
  });
});

describe('the adoption agreement', () => {
  const stack = (params?: object) => ({
    index: 1,
    routes: [{ name: 'MainTabs' }, { name: 'AdoptionAgreement', params }],
  });

  it('opens from its static path, never as a listing id', () => {
    const parsed = getStateFromPath('community/adoption/agreement', config) as any;
    expect(parsed.routes[parsed.routes.length - 1].name).toBe('AdoptionAgreement');
  });

  it('keeps the language in the address, both ways', () => {
    const parsed = getStateFromPath('community/adoption/agreement?lang=ru', config) as any;
    expect(parsed.routes[parsed.routes.length - 1].params).toEqual({ lang: 'ru' });
    expect(getPathFromState(stack({ lang: 'ru' }) as any, config)).toBe(
      '/community/adoption/agreement?lang=ru'
    );
    expect(getPathFromState(stack() as any, config)).toBe('/community/adoption/agreement');
  });
});
