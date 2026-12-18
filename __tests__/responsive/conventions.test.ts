import fs from 'fs';
import path from 'path';

/**
 * Conformance checks for the two-design rules in `WEB_LAYOUT.md`.
 *
 * The rest of the responsive suite asserts that the components *behave*. This file asserts that
 * the codebase keeps *following the rules* — which is the failure mode that matters after this
 * work lands, because it is silent. Nobody notices a new screen was built phone-only until
 * someone opens it on a desktop, and by then it is one of forty.
 *
 * Source scanning is a blunt instrument and these tests are deliberately narrow: each one encodes
 * a rule that is written down, with an allowlist for the cases that are genuinely exempt. A new
 * entry in an allowlist should be an explicit decision with a reason beside it, not a way to make
 * the test go quiet.
 */

const ROOT = path.join(__dirname, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const rel = (f: string) => path.relative(ROOT, f).replace(/\\/g, '/');
const read = (f: string) => fs.readFileSync(f, 'utf8');

const screenFiles = walk(path.join(ROOT, 'screens'));
const componentFiles = walk(path.join(ROOT, 'components'));
const containers = screenFiles.filter((f) => f.includes(`containers${path.sep}`));

describe('every screen opts into both designs', () => {
  /**
   * A screen gets its two layouts from `ScreenLayout` (or `AuthLayout` for the signed-out ones).
   * A screen that draws its own root gets neither for free, so it has to at least consult
   * `useResponsive` — otherwise it is phone-only by construction.
   */
  const EXEMPT: Record<string, string> = {
    // Registered in App.tsx but unreachable — Home and Search both go to ServiceDetail now.
    // Documented as orphaned in CLAUDE.md; adapting a dead screen would be waste.
    'screens/provider-detail-screen/containers/ProviderDetailScreen.tsx': 'orphaned, see CLAUDE.md',
  };

  it.each(containers.map((f) => [rel(f), f]))('%s', (name, file) => {
    if (EXEMPT[name as string]) return;
    const src = read(file as string);
    const usesLayout = /\b(ScreenLayout|AuthLayout)\b/.test(src);
    const usesResponsive = /\buseResponsive\b/.test(src);

    // The message is the point: a failure here should tell the next person what to do.
    expect(
      usesLayout || usesResponsive
        ? true
        : `${name} renders its own root without consulting useResponsive, so it is phone-only. ` +
            `Use ScreenLayout (see WEB_LAYOUT.md), or branch on useResponsive() if it genuinely ` +
            `needs a custom root.`
    ).toBe(true);
  });
});

describe('a screen that draws its own root is a named exception', () => {
  /**
   * The rule above lets a screen off with a `useResponsive` call, and five took it: they each
   * hand-rolled a root, a green slab, a back affordance and a width cap - a second copy of what
   * `ScreenLayout` draws, written as `isWebLayout ?` branches that then had to be kept in step
   * with the shared ones by hand. They were not. That is how the filter row on Partners stayed
   * pinned to the window after the rest of the app had been centred, and how these pages kept
   * scrolling inside their own column: the rule that flattens a screen's ScrollView keys on
   * ScreenLayout's scroller (styles/document-scroll.web.ts), so a screen outside it never got it.
   *
   * Consulting `useResponsive` is not the same as opting into the design, so the list itself is
   * pinned here. A screen genuinely unlike a page may still draw its own root - it just has to
   * say so, and say why, which makes joining this list a decision somebody reviews rather than
   * the path of least resistance.
   */
  const OWN_ROOT: Record<string, string> = {
    'screens/messages-screen/containers/ChatScreen.tsx':
      'picks the frame for components/ChatThread — the bare thread on a phone, the two-pane ' +
      'messenger on web. The thread is not a page: header and composer pinned with only the ' +
      'messages moving between them, so it needs the scroll pane of its own that ScreenLayout ' +
      'exists to remove',
    'screens/booking-confirmed-screen/containers/BookingConfirmedScreen.tsx':
      'a full-bleed confirmation - one centred message, no page chrome to share',
    'screens/partner-welcome-screen/containers/PartnerWelcomeScreen.tsx':
      'same: a welcome splash, not a page',
    'screens/provider-detail-screen/containers/ProviderDetailScreen.tsx':
      'orphaned and unreachable, see CLAUDE.md',
    // Debt, not design. Both carry the exact pattern removed from the five above, and both
    // should move onto ScreenLayout - PartnerDetails needs its hand-rolled absolute footer
    // resolved against StickyFooter first, which is a design decision rather than a rename.
    'screens/admin-new-requests-screen/containers/ApplicationReviewScreen.tsx':
      'TODO: same hand-rolled root as the migrated five',
    'screens/admin-partners-screen/containers/PartnerDetailsScreen.tsx':
      'TODO: same, plus an absolute footer to reconcile with StickyFooter',
  };

  it('and there are no unlisted ones', () => {
    const offenders = containers
      .filter((f) => !/\b(ScreenLayout|AuthLayout)\b/.test(read(f)))
      .map(rel)
      .filter((f) => !(f in OWN_ROOT));

    expect(offenders).toEqual([]);
  });

  it('and the list has no stale entries', () => {
    const stale = Object.keys(OWN_ROOT).filter((name) => {
      const file = containers.find((f) => rel(f) === name);
      return !file || /\b(ScreenLayout|AuthLayout)\b/.test(read(file));
    });

    expect(stale).toEqual([]);
  });
});

describe('Platform.OS is not used for layout', () => {
  /**
   * `Platform.OS === 'web'` is for **capability** differences — storage, pickers, paste events,
   * key listeners. Using it for layout is what puts a sidebar on a phone browser, which is the
   * single decision this whole design rests on.
   *
   * Rather than banning the check, this pins the places that use it, so adding one is a
   * deliberate act that updates this list with a reason.
   */
  const ALLOWED: Record<string, string> = {
    'screens/partner-application-screen/containers/PartnerApplicationScreen.tsx':
      'DocumentPicker exposes a native File on web — read via FileReader',
    'screens/verify-email-screen/containers/VerifyEmailScreen.tsx':
      'onPaste is a DOM event; native has no paste handler on TextInput',
    'components/shared/PatternBackground.tsx':
      'ImageBackground resizeMode="repeat" does not tile on react-native-web — it draws one tile ' +
      'in the corner — so web tiles through CSS background-repeat instead',
    'components/layout/SideNav.tsx':
      'the sidebar sizes to its own labels via CSS width:fit-content, which Yoga has no ' +
      'equivalent for — native falls back to a fixed width',
    'screens/messages-screen/components/MessageComposer.tsx':
      'a hardware keyboard: in a browser Enter sends and Shift+Enter adds a line, which a ' +
      "multiline field's onSubmitEditing never does there; a phone's return key keeps adding a line",
    'components/shared/PrivateImage.tsx':
      'an <img> in a browser cannot send an Authorization header, so web fetches the bytes and ' +
      'shows a blob URL; native Image takes the header directly',
  };

  it('only appears where a capability genuinely differs', () => {
    const offenders = [...screenFiles, ...componentFiles]
      .filter((f) => /Platform\.OS === 'web'/.test(read(f)))
      .map(rel)
      .filter((f) => !(f in ALLOWED));

    expect(offenders).toEqual([]);
  });
});

describe('dialogs can be dismissed with Esc', () => {
  /**
   * `<Modal onRequestClose>` fires for Android's hardware back button and for nothing else, so a
   * modal without `useEscapeToClose` ignores the first key a desktop user reaches for.
   */
  const EXEMPT: Record<string, string> = {
    // Its own dropdown, dismissed by the transparent backdrop; Esc would close the whole menu
    // while the user is mid-hover, which is not what a menu does.
    'components/layout/TopBar.tsx': 'account menu, backdrop-dismissed',
    // Full-screen map pickers with an explicit confirm/cancel — Esc mid-pin-drop would discard
    // the address the user just placed.
    'components/shared/MapAddressPicker.tsx': 'map picker with explicit confirm',
    'components/shared/MapAddressPicker.google.tsx':
      'the parked Google version of the map picker: imported by nothing',
    'components/shared/MapAddressPicker.web.tsx': 'map picker with explicit confirm',
  };

  it('every <Modal> either handles Esc or is listed as exempt', () => {
    const offenders = [...screenFiles, ...componentFiles]
      .filter((f) => {
        const src = read(f);
        // ResponsiveModal handles Esc itself, so a screen using it needs nothing.
        const hasRawModal = /<Modal[\s>]/.test(src);
        return hasRawModal && !/useEscapeToClose/.test(src);
      })
      .map(rel)
      .filter((f) => !(f in EXEMPT))
      // ResponsiveModal IS the implementation.
      .filter((f) => f !== 'components/shared/ResponsiveModal.tsx');

    expect(offenders).toEqual([]);
  });
});

describe('the nav bars cannot drift apart', () => {
  it('TabBar and SideNav both read navItems, and neither keeps its own list', () => {
    // The two bars showing different destinations, or gating them differently by role, is
    // invisible while you are looking at either one of them.
    const tabBar = read(path.join(ROOT, 'components', 'shared', 'TabBar.tsx'));
    const sideNav = read(path.join(ROOT, 'components', 'layout', 'SideNav.tsx'));

    expect(tabBar).toMatch(/from '\.\.\/\.\.\/navigation\/navItems'/);
    expect(sideNav).toMatch(/from '\.\.\/\.\.\/navigation\/navItems'/);

    // A hardcoded route name in either file would be a second source of truth.
    for (const [name, src] of [
      ['TabBar', tabBar],
      ['SideNav', sideNav],
    ] as const) {
      expect(
        `${name}: ${/'(Home|Search|Community|Profile|PartnerHub|AdminDashboard)'/.test(src)}`
      ).toBe(`${name}: false`);
    }
  });

  it('TabBar renders nothing off the phone design', () => {
    // Two navigations on one screen is the obvious failure of running both designs from one tree.
    const tabBar = read(path.join(ROOT, 'components', 'shared', 'TabBar.tsx'));
    expect(tabBar).toMatch(/if \(!isMobile\) return null;/);
  });
});

describe('there is one back affordance on the web design', () => {
  /**
   * `BackLink` is it. The web design puts the way back in the page flow above the title, as a
   * labelled link; the phone design keeps the white arrow on `AppHeader`'s green slab.
   *
   * This is pinned because it had already drifted: `PageHeader` drew the link while the three
   * admin screens that hand-roll a header drew a bordered circle beside the title instead, so
   * which shape you got depended on which screen you were looking at.
   *
   * A file may still draw `arrow-back` for the phone design or for a genuinely different
   * surface — listed here with the reason, as elsewhere in this file.
   */
  const ALLOWED: Record<string, string> = {
    'components/shared/BackLink.tsx': 'the web affordance itself',
    'components/shared/AppHeader.tsx': "the phone design's arrow, on the green slab",
    'screens/admin-partners-screen/containers/PartnerDetailsScreen.tsx': 'phone branch only',
    'screens/admin-new-requests-screen/containers/ApplicationReviewScreen.tsx': 'phone branch only',
    'screens/my-schedule-screen/containers/MyScheduleScreen.tsx': 'phone branch only',
    'screens/messages-screen/components/ChatThread.tsx':
      'a chat thread header is a toolbar beside the avatar, not a page title block',
    'screens/provider-detail-screen/containers/ProviderDetailScreen.tsx':
      'orphaned and unreachable, see CLAUDE.md',
  };

  it('screens do not hand-roll one', () => {
    const offenders = [...screenFiles, ...componentFiles]
      .filter((f) => /name="arrow-back"/.test(read(f)))
      .map(rel)
      .filter((f) => !(f in ALLOWED));

    expect(offenders).toEqual([]);
  });

  it('PageHeader delegates rather than drawing its own', () => {
    const pageHeader = read(path.join(ROOT, 'components', 'shared', 'PageHeader.tsx'));
    expect(pageHeader).toMatch(/<BackLink/);
    expect(/name="arrow-back"/.test(pageHeader)).toBe(false);
  });
});

describe('className only goes where NativeWind can see it', () => {
  /**
   * NativeWind rewrites `className` for the core React Native components it knows about. On
   * anything else — a third-party component, or a component held in a variable — the prop is
   * passed straight through and **dropped in silence**: no type error, no lint error, no warning.
   * The element renders unstyled, which for a layout class means a collapsed or full-bleed box
   * rather than anything that looks like a mistake.
   *
   * That has cost this codebase three real bugs, all found in one week:
   *
   *  - `ChatScreen`'s root was `<Root className={...}>` with `Root` a variable, so the thread lost
   *    its background and its flex — bubbles on the pet pattern, composer stranded mid-page.
   *  - `ServicePreviewScreen` had the same shape and the same result.
   *  - `<KeyboardAvoidingView className="flex-1">` in `ChatScreen` and `AuthLayout`: it comes from
   *    react-native-keyboard-controller, so the flex vanished and the composer sat under the last
   *    message instead of at the foot of the view.
   *
   * The fix in every case is `style` instead. This pins it, because the failure is invisible until
   * someone looks at the screen.
   */
  const ALLOWED = new Set([
    // Core RN components NativeWind handles.
    'View',
    'Text',
    'ScrollView',
    'Image',
    'ImageBackground',
    'TextInput',
    'Pressable',
    'TouchableOpacity',
    'TouchableHighlight',
    'TouchableWithoutFeedback',
    'SafeAreaView',
    'ActivityIndicator',
    'Modal',
    'FlatList',
    'SectionList',
    'Switch',
    // Project components that take a `className` prop and forward it onto a core one.
    'StickyFooter',
    'Avatar',
    'Button',
    'ServicePhoto',
    'LegalAgreement',
    'FormIssues',
    'SectionTitle',
  ]);

  /**
   * The tag a `className` belongs to: walk back to the `<` that opened the tag it sits in.
   *
   * Deliberately not a regex over the whole element — `className` is often several lines below
   * its tag name, and matching that across newlines while still stopping at the right `>` is
   * exactly the kind of pattern that silently matches nothing.
   */
  function owningTag(src: string, at: number): string | null {
    const open = src.lastIndexOf('<', at);
    if (open === -1) return null;
    // A `>` between the tag and the attribute means they belong to different elements.
    if (src.slice(open, at).includes('>')) return null;
    const name = /^<([A-Za-z][A-Za-z0-9_.]*)/.exec(src.slice(open, at));
    return name ? name[1] : null;
  }

  it('is not passed to a component NativeWind does not process', () => {
    const offenders: string[] = [];

    for (const file of [...screenFiles, ...componentFiles, path.join(ROOT, 'App.tsx')]) {
      if (!fs.existsSync(file)) continue;
      const src = read(file);

      for (let i = src.indexOf('className='); i !== -1; i = src.indexOf('className=', i + 1)) {
        const tag = owningTag(src, i);
        // No tag means this is a `className` prop being declared or forwarded, not applied.
        if (!tag || ALLOWED.has(tag)) continue;
        offenders.push(`${rel(file)}: <${tag} className=…>`);
      }
    }

    expect(offenders).toEqual([]);
  });
});

describe('the native gate stays shut', () => {
  it('RESPONSIVE_ON_NATIVE is false and lives in exactly one place', () => {
    // Flipping it is a decision about every screen in the app, so it should be a visible diff in
    // one file — not something that drifts in behind a `Platform.OS` check somewhere.
    const hook = read(path.join(ROOT, 'hooks', 'useResponsive.ts'));
    expect(hook).toMatch(/const RESPONSIVE_ON_NATIVE = false;/);

    const others = [...screenFiles, ...componentFiles].filter((f) =>
      /RESPONSIVE_ON_NATIVE/.test(read(f))
    );
    expect(others.map(rel)).toEqual([]);
  });
});
