import fs from 'fs';
import path from 'path';
import {
  COMMUNITY_LIVE,
  NEEDS_SUPPORT_CONTACT,
  communityAreaShown,
} from '../navigation/communityFeatures';

/**
 * Adoption and the forum carry members' public content, so a build made for the public shows them
 * only with a published support contact (App Store 1.2; notices about unlawful content from people
 * without an account; backend docs/community/foundations.md §6.11). The app is in staging
 * (owner, 2026-12-13) and the address doesn't exist yet (review-later.md OWN-1), so FE-C3 narrowed
 * this gate from "every build" to the public one: a staging build shows them, a public build
 * (`EXPO_PUBLIC_RELEASE_STAGE=public`) hides them until `EXPO_PUBLIC_SUPPORT_EMAIL` is set.
 */

const ROOT = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('which areas a build shows', () => {
  const staging = { publicRelease: false, supportEmail: null };
  const publicNoAddress = { publicRelease: true, supportEmail: null };
  const publicWithAddress = { publicRelease: true, supportEmail: 'support@petbooker.rs' };

  it('adoption and the forum need the address in a public build, and nowhere else', () => {
    expect(NEEDS_SUPPORT_CONTACT).toEqual(['adoption', 'forum']);
    for (const area of NEEDS_SUPPORT_CONTACT) {
      expect(communityAreaShown(area, publicNoAddress)).toBe(false);
      expect(communityAreaShown(area, publicWithAddress)).toBe(COMMUNITY_LIVE[area]);
      expect(communityAreaShown(area, staging)).toBe(COMMUNITY_LIVE[area]);
    }
  });

  it("health shows wherever it is switched on: no one else sees a member's records", () => {
    expect(communityAreaShown('health', publicNoAddress)).toBe(COMMUNITY_LIVE.health);
    expect(communityAreaShown('health', staging)).toBe(COMMUNITY_LIVE.health);
  });
});

describe('which builds are public', () => {
  const eas = JSON.parse(read('eas.json'));
  const stage = (profile: string) => eas.build?.[profile]?.env?.EXPO_PUBLIC_RELEASE_STAGE;

  it('the store profile is a public build; the internal ones are staging', () => {
    expect(stage('production')).toBe('public');
    expect(stage('preview')).toBeUndefined();
    expect(stage('development')).toBeUndefined();
  });

  it('the web build passes the stage through, staging unless set', () => {
    expect(read('docker-compose.web.yml')).toMatch(
      /EXPO_PUBLIC_RELEASE_STAGE:\s*"\$\{EXPO_PUBLIC_RELEASE_STAGE:-\}"/
    );
    const dockerfile = read('docker/Dockerfile.web');
    expect(dockerfile).toMatch(/^ARG EXPO_PUBLIC_RELEASE_STAGE$/m);
    expect(dockerfile).toMatch(/^ENV EXPO_PUBLIC_RELEASE_STAGE=\$\{EXPO_PUBLIC_RELEASE_STAGE\}$/m);
  });
});
