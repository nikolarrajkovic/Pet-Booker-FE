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
 * FE-C5 deletes this module and every `isCommunityLive` call once all three are live; the backend
 * write switches stay, as the incident lever.
 *
 * Tests mock this module rather than editing it:
 * `jest.mock('../navigation/communityFeatures', () => ({ isCommunityLive: (a) => mockLive(a) }))`.
 */
export type CommunityArea = 'adoption' | 'health' | 'forum';

export const COMMUNITY_LIVE: Readonly<Record<CommunityArea, boolean>> = {
  adoption: false,
  // FE-C4 (2026-12-14): health records are live. Health has no backend write switch (D25).
  health: true,
  forum: false,
};

/** Whether `area` is live; with no area, whether any is. */
export function isCommunityLive(area?: CommunityArea): boolean {
  return area ? COMMUNITY_LIVE[area] : Object.values(COMMUNITY_LIVE).some(Boolean);
}
