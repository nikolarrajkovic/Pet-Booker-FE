import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderDesktop, renderMobile, setPlatform } from '../test-utils';
import type { PetHealthRecordAttachmentDto } from '../../services/pet-health-records';

/**
 * B23 (WEB_LAYOUT.md): a private PDF, or a private photo through its Open button, opens on tap
 * through a five-minute link. The web opens a tab inside the tap and points it at the link; a phone
 * hands the link to the system browser.
 */

jest.mock('../../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../../i18n');
  return {
    useLocale: () => ({
      t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
      language: 'en',
    }),
  };
});

const mockLink = jest.fn(async (_recordId: number, attachmentId: number) => ({
  url: `/files/f${attachmentId}?token=t`,
  expiresAt: '2026-12-14T10:05:00Z',
}));
jest.mock('../../services/pet-health-records', () => ({
  ...jest.requireActual('../../services/pet-health-records'),
  getPetHealthAttachmentLink: (r: number, a: number) => mockLink(r, a),
}));

// The tiles and the viewer load private images with the session; that is not what's tested here.
jest.mock('../../components/shared/PrivateImage', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <View />, usePrivateImageSource: () => null };
});

import AttachmentGallery from '../../components/health/AttachmentGallery';

const FILES: PetHealthRecordAttachmentDto[] = [
  {
    id: 1,
    name: 'sticker.jpg',
    src: '/files/f1',
    mimeType: 'image/jpeg',
    contentType: 0,
    sizeBytes: 90_000,
  },
  {
    id: 2,
    name: 'lab.pdf',
    src: '/files/f2',
    mimeType: 'application/pdf',
    contentType: 1,
    sizeBytes: 1_258_291,
  },
];

const realOpen = window.open;
let tab: { opener: unknown; location: { href: string }; close: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  tab = { opener: {}, location: { href: '' }, close: jest.fn() };
  (window as { open: unknown }).open = jest.fn(() => tab);
});
afterEach(() => {
  setPlatform('web');
  (window as { open: unknown }).open = realOpen;
});

it('web: "Open PDF" opens a tab in the tap and points it at the five-minute link', async () => {
  renderDesktop(<AttachmentGallery recordId={8} attachments={FILES} />);
  expect(screen.getByText('1.2 MB')).toBeTruthy();

  await act(async () => {
    fireEvent.press(screen.getByLabelText('Open lab.pdf'));
  });

  expect(window.open).toHaveBeenCalledWith('about:blank', '_blank');
  expect(mockLink).toHaveBeenCalledWith(8, 2);
  expect(tab.location.href).toBe('http://api.test/files/f2?token=t');
});

it("web: a photo opens large, and its Open asks for a link like a PDF's", async () => {
  renderMobile(<AttachmentGallery recordId={8} attachments={FILES} />);

  fireEvent.press(screen.getByLabelText('View sticker.jpg'));
  await act(async () => {
    fireEvent.press(screen.getByText('Open'));
  });

  expect(mockLink).toHaveBeenCalledWith(8, 1);
  expect(tab.location.href).toBe('http://api.test/files/f1?token=t');
});

it('phone: "Open PDF" hands the link to the system browser, with no tab of its own', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderMobile(<AttachmentGallery recordId={8} attachments={FILES} />);
  setPlatform('ios');

  await act(async () => {
    fireEvent.press(screen.getByLabelText('Open lab.pdf'));
  });

  expect(window.open).not.toHaveBeenCalled();
  expect(openURL).toHaveBeenCalledWith('http://api.test/files/f2?token=t');
});
