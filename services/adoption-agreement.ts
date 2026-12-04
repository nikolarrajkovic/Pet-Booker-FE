import { apiJson, buildQuery, getApiBaseUrl } from './http';

/**
 * The Responsible Adoption Agreement: a free template PetBooker recommends for every adoption
 * (backend `docs/community/adoption-agreement.md`). The files are served by the API at
 * `GET /api/adoption-agreement?lang=&format=` and described by `GET /api/adoption-agreement/info`,
 * both public. The explanation around them is bundled text (i18n `agreement.*`).
 *
 * **Nothing is offered for download until `/info` says `published: true`.** Until a lawyer has
 * approved a version (BE-AG3) the API publishes nothing, so `/info` reads `published: false` and a
 * download answers 404 with a JSON body, which a download button would open in a browser tab.
 */

export type AgreementLanguage = 'sr' | 'en' | 'ru';
export type AgreementFormat = 'pdf' | 'docx';

export const AGREEMENT_LANGUAGES: readonly AgreementLanguage[] = ['sr', 'en', 'ru'];
export const AGREEMENT_FORMATS: readonly AgreementFormat[] = ['pdf', 'docx'];

/** How many items each list on the page has (`agreement.covers1..`, `how1..`, `after1..`). */
export const AGREEMENT_SECTION_COUNT = 7;
export const AGREEMENT_COVERS_COUNT = 10;
export const AGREEMENT_HOW_COUNT = 6;
export const AGREEMENT_AFTER_COUNT = 4;

export type AdoptionAgreementFile = {
  language: AgreementLanguage;
  format: AgreementFormat;
  fileName: string;
  sizeBytes: number;
};

export type AdoptionAgreementInfo = {
  /** null only while no version ships at all. */
  version: string | null;
  /** "YYYY-MM-DD"; null like `version`. */
  effectiveOn: string | null;
  isDraft: boolean;
  /** Whether the files can be downloaded; until then `files` is empty. */
  published: boolean;
  prevailingLanguage: AgreementLanguage;
  files: AdoptionAgreementFile[];
};

export function isAgreementLanguage(value: unknown): value is AgreementLanguage {
  return typeof value === 'string' && (AGREEMENT_LANGUAGES as readonly string[]).includes(value);
}

/**
 * Whether a request must carry the "willing to sign" confirmation: only once the server says the
 * agreement is published. Loading or failed (no info) is false, so the box never appears on a
 * guess and a request is never refused for a box the form didn't show.
 */
export function isAgreementConsentRequired(info: AdoptionAgreementInfo | undefined): boolean {
  return info?.published === true;
}

/** The download address: `{api}/api/adoption-agreement?lang=sr&format=pdf`. */
export function adoptionAgreementUrl(language: AgreementLanguage, format: AgreementFormat): string {
  return `${getApiBaseUrl()}/api/adoption-agreement?${buildQuery({ lang: language, format })}`;
}

/** The listed file for a language and format, if `/info` names one (for its size). */
export function agreementFile(
  info: AdoptionAgreementInfo | undefined,
  language: AgreementLanguage,
  format: AgreementFormat
): AdoptionAgreementFile | undefined {
  return info?.files.find((f) => f.language === language && f.format === format);
}

/** What the API currently publishes. Public; a signed-in caller sends their token as usual. */
export function getAdoptionAgreementInfo(): Promise<AdoptionAgreementInfo> {
  return apiJson<AdoptionAgreementInfo>('/api/adoption-agreement/info', {
    fallback: 'Failed to load the adoption agreement.',
    context: 'getAdoptionAgreementInfo',
  });
}
