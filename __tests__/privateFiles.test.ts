/**
 * Opening a private file through a five-minute signed link (FE-H3, `services/private-files.ts`).
 * The web opens a tab inside the tap, before the link is asked for, so a popup blocker lets it
 * through, then points it at the link; a phone hands the link to the system browser. A link that
 * can't be had closes the tab and says so.
 */
import { Linking } from 'react-native';
import { setPlatform } from './test-utils';

const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

import { openPrivateFile } from '../services/private-files';

const t = (key: string) => key;
const LINK = { url: '/files/abc.pdf?token=xyz' };
const realOpen = window.open;
/** The test window has no `open` of its own: give it one that hands back `tab`. */
const stubWindowOpen = (tab: object) => {
  const open = jest.fn(() => tab as unknown as Window);
  (window as { open: unknown }).open = open;
  return open;
};

beforeEach(() => {
  jest.restoreAllMocks();
  // Linking.openURL is already a mock under jest-expo: its calls outlive a restore.
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
});
afterEach(() => {
  setPlatform('web');
  (window as { open: unknown }).open = realOpen;
});

describe('web', () => {
  it('opens a tab at once, cuts it from this page, then points it at the link', async () => {
    setPlatform('web');
    const tab = { opener: {} as unknown, location: { href: '' }, close: jest.fn() };
    const open = stubWindowOpen(tab);
    let resolveLink!: (v: { url: string }) => void;
    const getLink = jest.fn(() => new Promise<{ url: string }>((r) => (resolveLink = r)));

    const opening = openPrivateFile(getLink, t as never);
    // Inside the tap, before the link has come back.
    expect(open).toHaveBeenCalledWith('about:blank', '_blank');
    expect(tab.location.href).toBe('');

    resolveLink(LINK);
    await opening;
    expect(tab.opener).toBeNull();
    expect(tab.location.href).toBe('http://api.test/files/abc.pdf?token=xyz');
    expect(tab.close).not.toHaveBeenCalled();
  });

  it('closes the tab and says so when the link request fails', async () => {
    setPlatform('web');
    const tab = { opener: {}, location: { href: '' }, close: jest.fn() };
    stubWindowOpen(tab);

    await openPrivateFile(() => Promise.reject(new Error('422')), t as never);

    expect(tab.close).toHaveBeenCalled();
    expect(mockAlert).toHaveBeenCalledWith('common.fileOpenErrorTitle', 'common.fileOpenErrorMsg');
  });
});

describe('phone', () => {
  it('hands the absolute link to the system browser', async () => {
    setPlatform('ios');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    await openPrivateFile(async () => LINK, t as never);

    expect(openURL).toHaveBeenCalledWith('http://api.test/files/abc.pdf?token=xyz');
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it('says so when the link request fails, and opens nothing', async () => {
    setPlatform('android');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    await openPrivateFile(() => Promise.reject(new Error('500')), t as never);

    expect(openURL).not.toHaveBeenCalled();
    expect(mockAlert).toHaveBeenCalledWith('common.fileOpenErrorTitle', 'common.fileOpenErrorMsg');
  });
});
