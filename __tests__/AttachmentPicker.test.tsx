import React, { useState } from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts } from './test-utils';
import type { AttachmentInput } from '../services/pet-health-records';

/**
 * A health record's files in its form (FE-H3, backend docs/community/health-records.md §6.6): a file
 * over 9 MB is refused when picked, at most ten are kept, a stored file can be removed, and the JMBG
 * hint is always there.
 */

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  return {
    useLocale: () => ({
      t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
      language: 'en',
    }),
  };
});

const mockShowError = jest.fn();
const mockShowInfo = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: mockShowError, showInfo: mockShowInfo, showSuccess: jest.fn() }),
}));

const mockPickPdfs = jest.fn();
const mockPickPhotos = jest.fn();
jest.mock('../services/attachment-picker', () => ({
  ...jest.requireActual('../services/attachment-picker'),
  pickHealthPdfs: (limit: number) => mockPickPdfs(limit),
  pickHealthPhotos: (limit: number) => mockPickPhotos(limit),
}));

import AttachmentPicker from '../screens/pet-health-record-form-screen/components/AttachmentPicker';

const KEPT: AttachmentInput = {
  kind: 'kept',
  attachment: {
    id: 5,
    name: 'vet-report.pdf',
    src: '/files/r.pdf',
    mimeType: 'application/pdf',
    contentType: 1,
    sizeBytes: 180 * 1024,
  },
};

let latest: AttachmentInput[] = [];
function Harness({ initial }: { initial: AttachmentInput[] }) {
  const [value, setValue] = useState(initial);
  latest = value;
  return <AttachmentPicker value={value} onChange={setValue} />;
}

beforeEach(() => {
  jest.clearAllMocks();
  latest = [];
});

describeBothLayouts('AttachmentPicker', ({ renderScreen }) => {
  it('shows the limit, the privacy line and, always, the JMBG hint', () => {
    renderScreen(<Harness initial={[]} />);

    expect(screen.getByText('Up to 10 photos or PDFs, 9 MB each')).toBeTruthy();
    expect(screen.getByText('Files are private: only you can open them.')).toBeTruthy();
    expect(
      screen.getByText(
        'Cover your JMBG before you add a photo or PDF of a passport or a registration form.'
      )
    ).toBeTruthy();
  });

  it('adds picked PDFs, asking for no more than there is room for, and refuses one over 9 MB', async () => {
    mockPickPdfs.mockResolvedValue([
      {
        uri: 'file:///lab.pdf',
        fileName: 'lab.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 200_000,
      },
      {
        uri: 'file:///scan.pdf',
        fileName: 'scan.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 9_500_000,
      },
    ]);
    renderScreen(<Harness initial={[KEPT]} />);

    await act(async () => {
      fireEvent.press(screen.getByText('Add PDF'));
    });

    expect(mockPickPdfs).toHaveBeenCalledWith(9);
    expect(mockShowError).toHaveBeenCalledWith("scan.pdf is over 9 MB, so it wasn't added.");
    expect(latest.map((i) => (i.kind === 'kept' ? i.attachment.name : i.fileName))).toEqual([
      'vet-report.pdf',
      'lab.pdf',
    ]);
    expect(screen.getByText('lab.pdf')).toBeTruthy();
    expect(screen.getByText('180 KB')).toBeTruthy();
  });

  it('removes a stored file, which the save then leaves out', () => {
    renderScreen(<Harness initial={[KEPT]} />);

    fireEvent.press(screen.getByLabelText('Remove vet-report.pdf'));

    expect(latest).toEqual([]);
    expect(screen.queryByText('vet-report.pdf')).toBeNull();
  });

  it('turns the buttons off at ten files', () => {
    const ten = Array.from(
      { length: 10 },
      (_, i): AttachmentInput => ({
        kind: 'local',
        key: `k${i}`,
        uri: `file:///f${i}.pdf`,
        fileName: `f${i}.pdf`,
        mimeType: 'application/pdf',
      })
    );
    renderScreen(<Harness initial={ten} />);

    fireEvent.press(screen.getByText('Add photo'));
    expect(mockPickPhotos).not.toHaveBeenCalled();
  });
});
