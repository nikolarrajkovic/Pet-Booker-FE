import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { withProviders } from './test-utils';

/**
 * The Admin Dashboard's adoption tile (backend docs/community/adoption-frontend.md §6.3.7): its
 * badge count is asked only while adoption is live and fails soft; the tile shows the badge.
 */

let mockLive = false;
jest.mock('../navigation/communityFeatures', () => ({
  isCommunityLive: (area?: string) => (area ? mockLive && area === 'adoption' : mockLive),
}));
const mockCountReports = jest.fn(async (_status: number) => 4);
jest.mock('../services/content-reports', () => ({
  ...jest.requireActual('../services/content-reports'),
  countContentReports: (status: number) => mockCountReports(status),
}));
const mockSummary = jest.fn(async (): Promise<any> => ({ awaitingModeration: 3 }));
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionSummary: () => mockSummary(),
}));

import {
  loadAdoptionQueueCount,
  loadOpenReportCount,
} from '../screens/admin-dashboard-screen/communityQueueCounts';
import QuickActionTile from '../screens/admin-dashboard-screen/components/QuickActionTile';

beforeEach(() => {
  jest.clearAllMocks();
  mockLive = false;
});

describe('loadAdoptionQueueCount', () => {
  it('asks nothing while adoption is dark', async () => {
    expect(await loadAdoptionQueueCount()).toBeNull();
    expect(mockSummary).not.toHaveBeenCalled();
  });

  it('counts the listings awaiting a decision once live', async () => {
    mockLive = true;
    expect(await loadAdoptionQueueCount()).toBe(3);
    mockSummary.mockResolvedValueOnce({ awaitingModeration: null });
    expect(await loadAdoptionQueueCount()).toBe(0);
  });

  it('fails soft before the role sync grants the summary', async () => {
    mockLive = true;
    mockSummary.mockRejectedValueOnce(new Error('401'));
    expect(await loadAdoptionQueueCount()).toBeNull();
  });
});

describe('loadOpenReportCount', () => {
  it('asks nothing while the Community is dark', async () => {
    expect(await loadOpenReportCount()).toBeNull();
    expect(mockCountReports).not.toHaveBeenCalled();
  });

  it('counts the open cases once an area is live, and fails soft', async () => {
    mockLive = true;
    expect(await loadOpenReportCount()).toBe(4);
    expect(mockCountReports).toHaveBeenCalledWith(0);
    mockCountReports.mockRejectedValueOnce(new Error('401'));
    expect(await loadOpenReportCount()).toBeNull();
  });
});

describe('QuickActionTile', () => {
  it('shows its badge in its label and opens on press', () => {
    const onPress = jest.fn();
    render(
      withProviders(
        <QuickActionTile
          icon="heart-half-outline"
          iconColor="#059669"
          iconBg="#ECFDF5"
          title="Adoption listings"
          subtitle="Approve listings before they go public"
          badge="3 new"
          onPress={onPress}
        />
      )
    );

    expect(screen.getByText('3 new')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Adoption listings, 3 new'));
    expect(onPress).toHaveBeenCalled();
  });
});
