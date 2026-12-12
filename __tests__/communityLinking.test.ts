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

describe('the forum (FE-F1)', () => {
  const top = (path: string) => {
    const parsed = getStateFromPath(path, config) as any;
    return parsed.routes[parsed.routes.length - 1];
  };
  const stack = (name: string, params?: object) => ({
    index: 1,
    routes: [{ name: 'MainTabs' }, { name, params }],
  });

  it('opens the list, with the category and My topics in the address', () => {
    expect(top('community/forum').name).toBe('Forum');
    expect(top('community/forum?category=3').params).toEqual({ category: 3 });
    expect(top('community/forum?view=mine').params).toEqual({ view: 'mine' });
    expect(getPathFromState(stack('Forum', { category: 3 }) as any, config)).toBe(
      '/community/forum?category=3'
    );
  });

  it('opens the form from its static path, never as a topic id', () => {
    expect(top('community/forum/new').name).toBe('CreateForumTopic');
    expect(top('community/forum/new?category=6').params).toEqual({ category: 6 });
  });

  it('opens a topic and its edit form by id, keeping the head start out of the address', () => {
    expect(top('community/forum/42')).toMatchObject({
      name: 'ForumTopic',
      params: { topicId: 42 },
    });
    expect(top('community/forum/42/edit')).toMatchObject({
      name: 'EditForumTopic',
      params: { topicId: 42 },
    });
    expect(
      getPathFromState(
        stack('ForumTopic', { topicId: 42, topic: { id: 42, title: 'x' } }) as any,
        config
      )
    ).toBe('/community/forum/42');
    expect(
      getPathFromState(stack('EditForumTopic', { topicId: 42, topic: { id: 42 } }) as any, config)
    ).toBe('/community/forum/42/edit');
  });
});
