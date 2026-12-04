/**
 * The agreement's service and the shared document helpers (backend
 * docs/community/adoption-agreement.md §6.3).
 */
import { Linking } from 'react-native';
import {
  adoptionAgreementUrl,
  agreementFile,
  isAgreementConsentRequired,
  isAgreementLanguage,
  type AdoptionAgreementInfo,
} from '../services/adoption-agreement';
import { formatFileSize, openDocument } from '../services/open-document';
import { translate } from '../i18n';
import { registerDateLanguage } from '../i18n/dates';

const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

const INFO: AdoptionAgreementInfo = {
  version: '2026-12-01',
  effectiveOn: '2026-12-01',
  isDraft: false,
  published: true,
  prevailingLanguage: 'sr',
  files: [
    { language: 'sr', format: 'pdf', fileName: 'Ugovor.pdf', sizeBytes: 184320 },
    { language: 'en', format: 'docx', fileName: 'Agreement.docx', sizeBytes: 300 },
  ],
};

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  mockAlert.mockClear();
});

it('builds the download address with lowercase keys', () => {
  expect(adoptionAgreementUrl('sr', 'pdf')).toBe(
    'http://api.test/api/adoption-agreement?lang=sr&format=pdf'
  );
  expect(adoptionAgreementUrl('ru', 'docx')).toBe(
    'http://api.test/api/adoption-agreement?lang=ru&format=docx'
  );
});

it('finds a listed file and knows the three languages', () => {
  expect(agreementFile(INFO, 'sr', 'pdf')?.sizeBytes).toBe(184320);
  expect(agreementFile(INFO, 'ru', 'pdf')).toBeUndefined();
  expect(agreementFile(undefined, 'sr', 'pdf')).toBeUndefined();
  expect(['sr', 'en', 'ru'].every(isAgreementLanguage)).toBe(true);
  expect(isAgreementLanguage('de')).toBe(false);
  expect(isAgreementLanguage(undefined)).toBe(false);
});

it('asks for the consent only once the server says the agreement is published', () => {
  expect(isAgreementConsentRequired(INFO)).toBe(true);
  expect(isAgreementConsentRequired({ ...INFO, published: false, files: [] })).toBe(false);
  expect(isAgreementConsentRequired(undefined)).toBe(false);
});

describe('formatFileSize', () => {
  const t = (lang: 'en' | 'sr') => (key: any, params?: any) => translate(lang, key, params);

  afterEach(() => registerDateLanguage('en'));

  it('reads in KB below a megabyte, at least 1, and nothing for 0', () => {
    expect(formatFileSize(184320, t('en'))).toBe('180 KB');
    expect(formatFileSize(300, t('en'))).toBe('1 KB');
    expect(formatFileSize(0, t('en'))).toBe('');
  });

  it("reads in MB with one decimal, in the reader's number format", () => {
    expect(formatFileSize(1.25 * 1024 * 1024, t('en'))).toBe('1.3 MB');
    registerDateLanguage('sr');
    expect(formatFileSize(1.25 * 1024 * 1024, t('sr'))).toBe('1,3 MB');
  });
});

describe('openDocument', () => {
  const t = (key: any) => key;

  it('opens the address and says so', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValueOnce(true);
    await expect(openDocument('http://api.test/file.pdf', t)).resolves.toBe(true);
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it('tells the user when nothing can open it', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no handler'));
    await expect(openDocument('http://api.test/file.pdf', t)).resolves.toBe(false);
    expect(mockAlert).toHaveBeenCalledWith('common.fileOpenErrorTitle', 'common.fileOpenErrorMsg');
  });
});
