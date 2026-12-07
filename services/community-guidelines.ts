import { apiJson } from './http';

/**
 * The Community guidelines (backend `docs/community/forum.md` §4.7, BE-M1). The text lives in this
 * app's i18n (`community.guidelinesS1Title` …), versioned by `COMMUNITY_GUIDELINES_VERSION`; the
 * server keeps the published versions and records which one each member accepted. The app
 * accepts its own version, the one whose text it showed. **Bump it with the text**, after the
 * backend has published that version.
 */
export const COMMUNITY_GUIDELINES_VERSION = '2026-12-01';
export const COMMUNITY_GUIDELINES_SECTION_COUNT = 6;

export type CommunityGuidelinesStatus = {
  /** The server's newest published version. */
  currentVersion: string;
  /** The newest published version this member accepted; null when none. */
  acceptedVersion: string | null;
  acceptedAt: string | null;
  /** True only when the member never accepted any version: posting is refused until they do. */
  mustAccept: boolean;
};

export function getCommunityGuidelinesStatus(): Promise<CommunityGuidelinesStatus> {
  return apiJson<CommunityGuidelinesStatus>('/api/community-guidelines', {
    fallback: 'Failed to load the community guidelines.',
    context: 'getCommunityGuidelinesStatus',
  });
}

export function acceptCommunityGuidelines(): Promise<CommunityGuidelinesStatus> {
  return apiJson<CommunityGuidelinesStatus>('/api/community-guidelines/accept', {
    method: 'POST',
    body: { version: COMMUNITY_GUIDELINES_VERSION },
    fallback: 'Failed to accept the community guidelines.',
    context: 'acceptCommunityGuidelines',
  });
}
