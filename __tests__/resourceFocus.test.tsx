import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';
import { useResource } from '../hooks/useResource';
import { usePagedList } from '../hooks/usePagedList';
import { clearCache, invalidate } from '../services/cache';

/**
 * Only the screen in front refetches when its data changes (review 2026-12-16, §4 "App", task
 * T21). An invalidation used to refetch every mounted reader of the resource: the tabs and stack
 * screens behind the one in front included, so one write could send a request per open screen.
 * A screen behind waits until it is shown, and then refreshes because its entry was marked stale.
 */

function fakeScreen(focused: { current: boolean }) {
  const listeners: Record<string, (() => void)[]> = {};
  return {
    isFocused: () => focused.current,
    addListener: (event: string, cb: () => void) => {
      (listeners[event] ??= []).push(cb);
      return () => {
        listeners[event] = listeners[event].filter((l) => l !== cb);
      };
    },
    emit: (event: string) => (listeners[event] ?? []).forEach((l) => l()),
  };
}

function Reader({ fetcher }: { fetcher: () => Promise<string> }) {
  const { data } = useResource(['bookings', 'focus-test'], fetcher);
  return <Text>{data ?? 'none'}</Text>;
}

describe('a reader of the cache', () => {
  beforeEach(() => clearCache());

  it('behind another screen, waits for its focus to refetch what a write changed', async () => {
    const focused = { current: true };
    const nav = fakeScreen(focused);
    let n = 0;
    const fetcher = jest.fn(async () => `v${++n}`);
    render(
      <NavigationContext.Provider value={nav as never}>
        <Reader fetcher={fetcher} />
      </NavigationContext.Provider>
    );
    expect(await screen.findByText('v1')).toBeTruthy();

    // Another screen is in front: a write elsewhere doesn't make this one fetch.
    focused.current = false;
    await act(async () => invalidate('bookings'));
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Shown again: it fetches, because its data was marked stale.
    focused.current = true;
    await act(async () => nav.emit('focus'));
    expect(await screen.findByText('v2')).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(2);

    // In front, a write refreshes it at once, as before.
    await act(async () => invalidate('bookings'));
    expect(await screen.findByText('v3')).toBeTruthy();
  });

  it('outside any screen counts as in front', async () => {
    let n = 0;
    const fetcher = jest.fn(async () => `v${++n}`);
    render(<Reader fetcher={fetcher} />);
    expect(await screen.findByText('v1')).toBeTruthy();
    await act(async () => invalidate('bookings'));
    expect(await screen.findByText('v2')).toBeTruthy();
  });
});

function List({ fetchPage }: { fetchPage: (page: number) => Promise<unknown> }) {
  const { items } = usePagedList(fetchPage as never, { resource: 'bookings' });
  return <Text>{(items as string[]).join(',') || 'none'}</Text>;
}

describe('a paged list', () => {
  it('behind another screen, refreshes on its next focus instead of at once', async () => {
    const focused = { current: true };
    const nav = fakeScreen(focused);
    let n = 0;
    const fetchPage = jest.fn(async () => ({
      items: [`r${++n}`],
      totalItems: 1,
      totalPages: 1,
      currentPage: 1,
      itemsPerPage: 20,
      hasMore: false,
    }));
    render(
      <NavigationContext.Provider value={nav as never}>
        <List fetchPage={fetchPage} />
      </NavigationContext.Provider>
    );
    expect(await screen.findByText('r1')).toBeTruthy();

    focused.current = false;
    await act(async () => invalidate('bookings'));
    expect(fetchPage).toHaveBeenCalledTimes(1);

    // Shown again inside the TTL: the change made while away still refreshes it.
    focused.current = true;
    await act(async () => nav.emit('focus'));
    expect(await screen.findByText('r2')).toBeTruthy();
  });
});
