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
