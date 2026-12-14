import { SUPPORT_EMAIL } from '../services/support';

/**
 * Which Community areas a build shows (backend `docs/community/foundations.md` §6.9).
 *
 * All three areas are live (adoption FE-C3, health FE-C4, the forum FE-C5; 2026-12-14), so the
 * per-area go-live switches are gone (FE-C5). One rule is left: members post in adoption and the
 * forum what others see, so a build made for the public shows them only with a published support
 * contact (App Store 1.2; the Terms name it for notices about unlawful content). The app is in
 * staging (owner, 2026-12-13) and no address exists yet (review-later.md OWN-1): a staging build
 * shows them, and a build made for the public (`EXPO_PUBLIC_RELEASE_STAGE=public`, the `production`
 * profile of `eas.json`) hides them until `EXPO_PUBLIC_SUPPORT_EMAIL` is set. Health records are a
 * member's own, so they always show. `__tests__/communityGoLiveGates.test.ts` pins the rule.
 *
 * Pausing an area is the backend's write switch (`COMMUNITY_*_WRITES`): it stops new posts and
 * hides nothing (foundations.md §3.5).
 *
 * Tests mock this module rather than setting the build:
 * `jest.mock('../navigation/communityAreas', () => ({ isCommunityAreaShown: (a) => mockShown(a) }))`.
 */
export type CommunityArea = 'adoption' | 'health' | 'forum';

/** The areas where members post what others see: a public build needs a support address for them. */
export const NEEDS_SUPPORT_CONTACT: readonly CommunityArea[] = ['adoption', 'forum'];

/** Whether this build is made for the public (a store build): `EXPO_PUBLIC_RELEASE_STAGE=public`. */
export const IS_PUBLIC_RELEASE = process.env.EXPO_PUBLIC_RELEASE_STAGE === 'public';

/** Whether `area` shows in a build of this kind. Pure, so the gate test can try every case. */
export function communityAreaShown(
  area: CommunityArea,
  build: { publicRelease: boolean; supportEmail: string | null }
): boolean {
  return !build.publicRelease || !NEEDS_SUPPORT_CONTACT.includes(area) || !!build.supportEmail;
}

const THIS_BUILD = { publicRelease: IS_PUBLIC_RELEASE, supportEmail: SUPPORT_EMAIL };

/** Whether `area` shows in this build. */
export function isCommunityAreaShown(area: CommunityArea): boolean {
  return communityAreaShown(area, THIS_BUILD);
}
