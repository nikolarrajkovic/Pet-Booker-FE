import fs from 'fs';
import path from 'path';
import { COMMUNITY_LIVE } from '../navigation/communityFeatures';

/**
 * Adoption and the forum carry members' public content, so they go live only with a published
 * support contact in every build (App Store 1.2; notices about unlawful content from people
 * without an account; backend docs/community/foundations.md §6.11). The address doesn't exist
 * yet (review-later.md OWN-1), so it stays optional for every build until then, and this test is
 * the gate: switching adoption or the forum on fails here until every build carries it.
 */

const ROOT = path.join(__dirname, '..');

/** The places a build takes the address from that don't carry it. */
function missingSupportEmail(eas: any, composeWeb: string): string[] {
  const missing = Object.entries(eas.build ?? {})
    .filter(([, profile]: [string, any]) => !profile?.env?.EXPO_PUBLIC_SUPPORT_EMAIL?.trim())
    .map(([name]) => `eas.json build.${name}`);
  if (!/EXPO_PUBLIC_SUPPORT_EMAIL:\s*"\$\{EXPO_PUBLIC_SUPPORT_EMAIL:\?/.test(composeWeb)) {
    missing.push('docker-compose.web.yml (required with :?)');
  }
  return missing;
}

it('finds every build that lacks the address', () => {
  expect(
    missingSupportEmail(
      {
        build: {
          preview: { env: {} },
          production: { env: { EXPO_PUBLIC_SUPPORT_EMAIL: 'a@b.rs' } },
        },
      },
      'EXPO_PUBLIC_SUPPORT_EMAIL: "${EXPO_PUBLIC_SUPPORT_EMAIL:-}"'
    )
  ).toEqual(['eas.json build.preview', 'docker-compose.web.yml (required with :?)']);
});

it('lets adoption and the forum go live only with the support address in every build', () => {
  if (!COMMUNITY_LIVE.adoption && !COMMUNITY_LIVE.forum) return;
  const eas = JSON.parse(fs.readFileSync(path.join(ROOT, 'eas.json'), 'utf8'));
  const compose = fs.readFileSync(path.join(ROOT, 'docker-compose.web.yml'), 'utf8');
  expect(missingSupportEmail(eas, compose)).toEqual([]);
});
