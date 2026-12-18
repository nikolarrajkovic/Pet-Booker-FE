import React from 'react';
import { act, render } from '@testing-library/react-native';
import { withProviders } from './test-utils';
import { ToastProvider, useToast } from '../context/ToastContext';
import type { ServiceSearchItem } from '../screens/search-screen/components/ListView';

/**
 * What a re-render costs (review 2026-12-16, §4 "App", task T21): the web search map was torn down
 * and built again on every change of the results, and a context whose value was a new object on
 * every render re-drew every screen reading it, so a toast showing and going re-rendered most of
 * the app twice.
 */

// ── the web search map ───────────────────────────────────────────────────────────────────────

const mockMaps: { destroy: jest.Mock; markers: { remove: jest.Mock; setPosition: jest.Mock }[] }[] =
  [];
const mockCreateWebMap = jest.fn(async () => {
  const map = {
    destroy: jest.fn(),
    markers: [] as { remove: jest.Mock; setPosition: jest.Mock }[],
  };
  mockMaps.push(map);
  return {
    provider: 'leaflet' as const,
    addMarker: jest.fn(() => {
      const marker = {
        remove: jest.fn(),
        setPosition: jest.fn(),
        setVisual: jest.fn(),
        setTitle: jest.fn(),
      };
      map.markers.push(marker);
      return marker;
    }),
    openPopup: jest.fn(),
    fitBounds: jest.fn(),
    destroy: map.destroy,
  };
});
jest.mock('../services/web-map', () => ({
  createWebMap: (...args: unknown[]) => (mockCreateWebMap as any)(...args),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('../context/LocaleContext', () => ({
  useLocale: () => ({ t: (k: string) => k, language: 'en', tEnum: () => '' }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const WebMap = require('../screens/search-screen/components/MapView.web').default;

const at = (id: number, latitude: number): ServiceSearchItem =>
  ({
    id,
    name: `Service ${id}`,
    service: 'Walk',
    rating: 0,
    reviews: 0,
    distance: '',
    price: 900,
    image: '',
    latitude,
    longitude: 20.46,
    dto: { id, serviceProviderId: 1 },
  }) as unknown as ServiceSearchItem;

const here = { latitude: 44.8, longitude: 20.45, loading: false };
const nodeMock = { createNodeMock: () => ({}) };

describe('the web search map', () => {
  beforeEach(() => {
    mockCreateWebMap.mockClear();
    mockMaps.length = 0;
  });

  it('is made once, and keeps its pins in step with the results by spot', async () => {
    const view = render(
      <WebMap services={[at(1, 44.81), at(2, 44.82)]} location={here} />,
      nodeMock
    );
    await act(async () => {});
    expect(mockCreateWebMap).toHaveBeenCalledTimes(1);
    // The reader's dot and two pins.
    expect(mockMaps[0].markers).toHaveLength(3);

    // A second page of results: one more pin on the same map.
    view.rerender(<WebMap services={[at(1, 44.81), at(2, 44.82), at(3, 44.83)]} location={here} />);
    await act(async () => {});
    expect(mockCreateWebMap).toHaveBeenCalledTimes(1);
    expect(mockMaps[0].destroy).not.toHaveBeenCalled();
    expect(mockMaps[0].markers).toHaveLength(4);

    // A narrower search: the spot that left loses its pin, the others stay.
    view.rerender(<WebMap services={[at(1, 44.81), at(3, 44.83)]} location={here} />);
    await act(async () => {});
    expect(mockMaps[0].markers[2].remove).toHaveBeenCalledTimes(1);
    expect(mockMaps[0].markers[1].remove).not.toHaveBeenCalled();
    expect(mockMaps[0].markers[3].remove).not.toHaveBeenCalled();
  });

  it('moves the dot when the reader moves, rather than making the map again', async () => {
    const services = [at(1, 44.81)];
    const view = render(<WebMap services={services} location={here} />, nodeMock);
    await act(async () => {});
    view.rerender(<WebMap services={services} location={{ ...here, latitude: 44.9 }} />);
    await act(async () => {});
    expect(mockCreateWebMap).toHaveBeenCalledTimes(1);
    expect(mockMaps[0].markers[0].setPosition).toHaveBeenCalledWith({ lat: 44.9, lng: 20.45 });
  });
});

// ── context values ───────────────────────────────────────────────────────────────────────────

describe('a toast', () => {
  it('does not re-render the screens that read the toast context', () => {
    let renders = 0;
    const Reader = React.memo(function Reader() {
      useToast();
      renders += 1;
      return null;
    });
    let api: ReturnType<typeof useToast> | undefined;
    function Grab() {
      api = useToast();
      return null;
    }
    render(
      withProviders(
        <ToastProvider>
          <Reader />
          <Grab />
        </ToastProvider>
      )
    );
    expect(renders).toBe(1);

    act(() => api!.showInfo('Saved'));
    expect(renders).toBe(1);
  });
});
