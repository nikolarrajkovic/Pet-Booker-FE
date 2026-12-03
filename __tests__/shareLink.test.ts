/**
 * Sharing a link to the web app (backend docs/community/adoption-frontend.md §3.1): a phone needs
 * the web app's public origin from the build, and without it Share hides itself.
 */
import { Share } from 'react-native';
import { canShare, shareLink, shareUrl } from '../services/share';
import { setPlatform } from './test-utils';

const ORIGINAL_NAVIGATOR = global.navigator;

afterEach(() => {
  setPlatform('web');
  delete process.env.EXPO_PUBLIC_WEB_BASE_URL;
  Object.defineProperty(global, 'navigator', { value: ORIGINAL_NAVIGATOR, configurable: true });
  jest.restoreAllMocks();
});

describe('on a phone', () => {
  it("can't share without the web app's origin", () => {
    setPlatform('ios');
    expect(canShare()).toBe(false);
    expect(shareUrl('community/adoption/12')).toBeNull();
  });

  it('puts the link in the url on iOS', async () => {
    setPlatform('ios');
    process.env.EXPO_PUBLIC_WEB_BASE_URL = 'https://app.example.test/';
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });

    expect(canShare()).toBe(true);
    await expect(shareLink('Mila', '/community/adoption/12')).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({
      message: 'Mila',
      url: 'https://app.example.test/community/adoption/12',
    });
  });

  it('puts the link in the message on Android, and reports a dismissed sheet', async () => {
    setPlatform('android');
    process.env.EXPO_PUBLIC_WEB_BASE_URL = 'https://app.example.test';
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.dismissedAction } as any);

    await expect(shareLink('Mila', 'community/adoption/12')).resolves.toBe('dismissed');
    expect(share).toHaveBeenCalledWith({
      message: 'Mila\nhttps://app.example.test/community/adoption/12',
    });
  });
});

describe('on the web', () => {
  const ORIGIN = 'https://web.example.test';
  const setNavigator = (value: object) =>
    Object.defineProperty(global, 'navigator', { value, configurable: true });

  // The web build shares the address it is served from.
  beforeEach(() =>
    Object.defineProperty(window, 'location', { value: { origin: ORIGIN }, configurable: true })
  );
  afterEach(() =>
    Object.defineProperty(window, 'location', { value: undefined, configurable: true })
  );

  it("uses the browser's share sheet when it has one", async () => {
    const share = jest.fn(async () => undefined);
    setNavigator({ share });

    expect(canShare()).toBe(true);
    await expect(shareLink('Mila', 'community/adoption/12')).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({
      title: 'Mila',
      url: `${ORIGIN}/community/adoption/12`,
    });
  });

  it('copies the link when the browser has no share sheet', async () => {
    const writeText = jest.fn(async () => undefined);
    setNavigator({ clipboard: { writeText } });

    await expect(shareLink('Mila', 'community/adoption/12')).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/community/adoption/12`);
  });

  it('treats a closed share sheet as dismissed, not an error', async () => {
    setNavigator({
      share: jest.fn(async () => {
        throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
      }),
    });

    await expect(shareLink('Mila', 'community/adoption/12')).resolves.toBe('dismissed');
  });
});
