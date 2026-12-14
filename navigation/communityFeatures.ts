/**
 * Go-live switches for the Community section (backend `docs/community/foundations.md` §6.9).
 *
 * The three areas are built in many PRs that merge dark: while an area's switch is `false` its
 * screens may exist and open by URL, but nothing in the app links to them — no tab, no sidebar
 * item, no hub tile. With every area off, the Community tab and the sidebar group are absent too.
 *
 * Each area's go-live PR (FE-C3 adoption, FE-C4 health, FE-C5 forum) flips its switch, and merges
 * only after that area's backend is deployed, AuthApi restarted, its e2e script green, its backend
 * writes switched on (`COMMUNITY_*_WRITES`, the API's own switches) and its go-live gates met.
 * FE-C5 deletes the switches once all three are live; the backend write switches stay, as the
 * incident lever.
 *
 * **A public build shows adoption and the forum only with a support address** (FE-C3). Members post
 * there what others see, so the store requires a contact for notices about it (App Store 1.2; the
 * Terms name it). The app is in staging (owner, 2026-12-13) and no address exists yet
 * (review-later.md OWN-1): a staging build shows them, and a build made for the public
 * (`EXPO_PUBLIC_RELEASE_STAGE=public`, the `production` profile of `eas.json`) hides them until
 * `EXPO_PUBLIC_SUPPORT_EMAIL` is set. `__tests__/communityGoLiveGates.test.ts` pins both.
 *
 * Tests mock this module rather than editing it:
 * `jest.mock('../navigation/communityFeatures', () => ({ isCommunityLive: (a) => mockLive(a) }))`.
 */
import { SUPPORT_EMAIL } from '../services/support';

export type CommunityArea = 'adoption' | 'health' | 'forum';

export const COMMUNITY_LIVE: Readonly<Record<CommunityArea, boolean>> = {
  // FE-C3 (2026-12-14): adoption and fostering are live (in a public build, only with a support
  // address; see above).
  adoption: true,
  // FE-C4 (2026-12-14): health records are live. Health has no backend write switch (D25).
  health: true,
  forum: false,
};

/** The areas where members post what others see: a public build needs a support address for them. */
export const NEEDS_SUPPORT_CONTACT: readonly CommunityArea[] = ['adoption', 'forum'];

/** Whether this build is made for the public (a store build): `EXPO_PUBLIC_RELEASE_STAGE=public`. */
export const IS_PUBLIC_RELEASE = process.env.EXPO_PUBLIC_RELEASE_STAGE === 'public';

/** Whether `area` shows in a build of this kind. Pure, so the gate test can try every case. */
export function communityAreaShown(
  area: CommunityArea,
  build: { publicRelease: boolean; supportEmail: string | null }
): boolean {
  if (!COMMUNITY_LIVE[area]) return false;
  return !build.publicRelease || !NEEDS_SUPPORT_CONTACT.includes(area) || !!build.supportEmail;
}

const THIS_BUILD = { publicRelease: IS_PUBLIC_RELEASE, supportEmail: SUPPORT_EMAIL };

/** Whether `area` is live in this build; with no area, whether any is. */
export function isCommunityLive(area?: CommunityArea): boolean {
  if (area) return communityAreaShown(area, THIS_BUILD);
  return (Object.keys(COMMUNITY_LIVE) as CommunityArea[]).some((a) =>
    communityAreaShown(a, THIS_BUILD)
  );
}
