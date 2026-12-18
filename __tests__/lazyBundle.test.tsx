import React from 'react';
import * as fs from 'fs';
import * as path from 'path';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { lazyScreen } from '../navigation/lazyScreen';
import { dictionaries, ensureLanguage, translate } from '../i18n';

/**
 * What the web entry file no longer carries (review 2026-12-16, T21): the Serbian and Russian
 * dictionaries and the admin, partner and Community screens are fetched when needed.
 */

jest.mock('../components/shared/PetLoader', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return () => <RNText>loading</RNText>;
});

describe('a lazy screen', () => {
  it('shows the loader, then the screen with its props', async () => {
    const Screen = lazyScreen(async () => ({
      default: ({ title }: { title: string }) => <Text>{title}</Text>,
    }));
    render(<Screen title="Admin dashboard" />);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByText('Admin dashboard')).toBeTruthy();
  });
});

describe('a dictionary loaded on demand', () => {
  it('reads English until its language is loaded, then the language', async () => {
    const sr = dictionaries.sr;
    delete dictionaries.sr; // as on the web before the file arrives
    try {
      expect(translate('sr', 'common.save')).toBe(translate('en', 'common.save'));
      await ensureLanguage('sr');
      expect(translate('sr', 'common.save')).toBe(sr!.common.save);
    } finally {
      dictionaries.sr = sr;
    }
  });
});

describe('App.tsx', () => {
  // A static import puts the screen back in the entry file; only lazyScreen keeps it out.
  const app = fs.readFileSync(path.join(__dirname, '..', 'App.tsx'), 'utf8');
  const lazyAreas = [
    'admin-',
    'partner-',
    'become-partner-',
    'application-submitted-',
    'my-schedule-',
    'my-services-',
    'business-profile-',
    'service-preview-',
    'new-requests-',
    'promotions-',
    'time-off-',
    'community-',
    'adoption-',
    'forum-',
    'blocked-users-',
  ];

  it.each(lazyAreas)('imports no %s screen statically', (area) => {
    expect(app).not.toMatch(new RegExp(`^import .* from '\\./screens/${area}`, 'm'));
  });

  it('loads the group-request inbox lazily but not the customer forms', () => {
    expect(app).toMatch(/GroupRequestsScreen = lazyScreen/);
    expect(app).toMatch(/^import CreateGroupRequestScreen from/m);
  });
});
