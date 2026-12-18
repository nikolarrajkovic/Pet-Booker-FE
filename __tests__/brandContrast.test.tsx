import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Text on the brand green must be readable (review 2026-12-16, T22).
 *
 * White text on the brand green (`#00C870`) was about 2.2:1 and green link text on white about
 * 3.1:1; WCAG AA asks 4.5:1 for text, and 3:1 for an icon or a control's outline. The brand green
 * stays the fill and what is written on it is dark green (`brand-900`, the owner's choice). This
 * test reads
 * the colour classes the components really render, looks each one up in the Tailwind palette,
 * and computes the contrast, so a palette or class change that makes the text unreadable again
 * fails here and not in a user's eyes.
 */

let mockDark = false;

jest.mock('../context/ThemeContext', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => ({ isDarkMode: mockDark, toggleDarkMode: jest.fn() }),
}));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (_n: string, v: unknown) => String(v),
    language: 'en',
  };
  return { useLocale: () => value };
});

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false, goBack: jest.fn() }),
  useRoute: () => ({ name: 'Home', key: 'k', params: undefined }),
}));

import Button from '../components/shared/Button';
import AppHeader from '../components/shared/AppHeader';
import AuthLayout from '../components/layout/AuthLayout';
import { BRAND, ON_BRAND_GREEN, themeColors } from '../hooks/useThemeColors';

const PALETTE: Record<string, string> = require('../tailwind.config.js').theme.extend.colors.brand;
const TAILWIND: Record<string, Record<string, string>> = require('tailwindcss/colors');

// ── WCAG 2.x contrast ────────────────────────────────────────────────────────────────────────

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const NON_TEXT = 3;

/** Every pair below `min`, with its ratio — `[]` when all of them read. */
function below(min: number, pairs: [foreground: string, background: string][]) {
  return pairs
    .map(([fg, bg]) => ({ fg, bg, ratio: Math.round(contrast(fg, bg) * 100) / 100 }))
    .filter((p) => p.ratio < min);
}

// ── From a class name to a colour ────────────────────────────────────────────────────────────

/** The colour a `bg-*`, `text-*` or `border-*` class in `classes` paints, as `#RRGGBB`. */
function colourOf(classes: string | undefined, kind: 'bg' | 'text' | 'border'): string {
  const tokens = (classes ?? '').split(/\s+/);
  for (const token of tokens) {
    const m = token.match(new RegExp(`^${kind}-(.+)$`));
    if (!m) continue;
    const value = m[1];
    const literal = value.match(/^\[(#[0-9a-fA-F]{6})\]$/);
    if (literal) return literal[1].toUpperCase();
    if (value === 'white') return '#FFFFFF';
    if (value === 'black') return '#000000';
    const scale = value.match(/^([a-z]+)-(\d{2,3})$/);
    if (scale && scale[1] === 'brand') return PALETTE[scale[2]].toUpperCase();
    if (scale && TAILWIND[scale[1]]?.[scale[2]]) return TAILWIND[scale[1]][scale[2]].toUpperCase();
  }
  throw new Error(`No ${kind} colour in "${classes}"`);
}

/** The grounds a link-coloured text or an outline sits on, per theme. */
function grounds(dark: boolean): string[] {
  const { hex } = themeColors(dark);
  return [hex.bg, hex.card].map((h) => h.toUpperCase());
}

function withSafeArea(ui: React.ReactElement) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}>
      {ui}
    </SafeAreaProvider>
  );
}

afterEach(() => {
  mockDark = false;
});

describe('the palette constants', () => {
  it('mirror the brand-* tokens in tailwind.config.js', () => {
    for (const [shade, hex] of Object.entries(BRAND)) {
      expect({ shade, hex }).toEqual({ shade, hex: PALETTE[shade] });
    }
  });

  it('the dark green reads at 4.5:1 on the brand green and on the lighter header buttons', () => {
    expect(
      below(TEXT, [
        [ON_BRAND_GREEN, BRAND[500]],
        [ON_BRAND_GREEN, BRAND[400]],
      ])
    ).toEqual([]);
  });
});

describe.each([false, true])('Button (dark mode: %s)', (dark) => {
  function rendered(variant: 'primary' | 'secondary' | 'outline' | 'ghost') {
    mockDark = dark;
    const tree = render(<Button text="Continue" variant={variant} onPress={() => {}} />);
    const touchable = tree.UNSAFE_getByType(TouchableOpacity);
    const label = tree.UNSAFE_getAllByType(Text).find((t) => t.props.children === 'Continue')!;
    return { box: touchable.props.className as string, text: label.props.className as string };
  }

  it.each(['primary', 'secondary'] as const)('%s: its label reads on its fill', (variant) => {
    const { box, text } = rendered(variant);
    expect(below(TEXT, [[colourOf(text, 'text'), colourOf(box, 'bg')]])).toEqual([]);
  });

  it.each(['outline', 'ghost'] as const)(
    '%s: its label reads on the page and a card',
    (variant) => {
      const { text } = rendered(variant);
      const label = colourOf(text, 'text');
      expect(
        below(
          TEXT,
          grounds(dark).map((g) => [label, g])
        )
      ).toEqual([]);
    }
  );

  it('outline: its border stands out from the page and a card', () => {
    const { box } = rendered('outline');
    const border = colourOf(box, 'border');
    expect(
      below(
        NON_TEXT,
        grounds(dark).map((g) => [border, g])
      )
    ).toEqual([]);
  });
});

/** The class name of the outermost host View — the header band itself. */
function bandClasses(tree: ReturnType<typeof render>, marker: string): string {
  const band = tree
    .UNSAFE_getAllByType(View)
    .find((v) => typeof v.props.className === 'string' && v.props.className.includes(marker));
  if (!band) throw new Error(`No View with "${marker}" in its classes`);
  return band.props.className;
}

function textClasses(tree: ReturnType<typeof render>, content: string): string {
  return tree.UNSAFE_getAllByType(Text).find((t) => t.props.children === content)!.props.className;
}

describe.each([false, true])('the phone header (dark mode: %s)', (dark) => {
  it('title and subtitle read on the band', () => {
    mockDark = dark;
    const tree = render(
      withSafeArea(<AppHeader title="Bookings" subtitle="All of them" rounded />)
    );
    const band = colourOf(bandClasses(tree, 'rounded-b-3xl'), 'bg');

    expect(
      below(TEXT, [
        [colourOf(textClasses(tree, 'Bookings'), 'text'), band],
        [colourOf(textClasses(tree, 'All of them'), 'text'), band],
      ])
    ).toEqual([]);
  });

  it('the back and bell buttons: an icon that stands out from its circle', () => {
    mockDark = dark;
    const tree = render(
      withSafeArea(<AppHeader title="Bookings" showBackButton showNotificationButton rounded />)
    );
    const pairs = tree.UNSAFE_getAllByType(TouchableOpacity).map((button) => {
      const icon = button.findAll(
        (n: { props: Record<string, unknown> }) =>
          typeof n.props.name === 'string' && typeof n.props.color === 'string'
      )[0];
      const colour = icon.props.color === 'white' ? '#FFFFFF' : icon.props.color.toUpperCase();
      return [colour, colourOf(button.props.className, 'bg')] as [string, string];
    });

    expect(pairs).toHaveLength(2);
    expect(below(NON_TEXT, pairs)).toEqual([]);
  });
});

describe.each([false, true])('the sign-in band (dark mode: %s)', (dark) => {
  it('title and subtitle read on the band', () => {
    mockDark = dark;
    const tree = render(
      withSafeArea(
        <AuthLayout title="Welcome back" subtitle="Sign in to continue">
          <View />
        </AuthLayout>
      )
    );
    const band = colourOf(bandClasses(tree, 'rounded-b-3xl'), 'bg');

    expect(
      below(TEXT, [
        [colourOf(textClasses(tree, 'Welcome back'), 'text'), band],
        [colourOf(textClasses(tree, 'Sign in to continue'), 'text'), band],
      ])
    ).toEqual([]);
  });
});

describe('the links colour', () => {
  it.each([false, true])('reads on the page and a card (dark mode: %s)', (dark) => {
    const { linkText, linkBorder, hex } = themeColors(dark);
    const text = colourOf(linkText, 'text');
    const border = colourOf(linkBorder, 'border');
    expect(
      below(
        TEXT,
        grounds(dark).map((g) => [text, g])
      )
    ).toEqual([]);
    expect(
      below(
        TEXT,
        grounds(dark).map((g) => [hex.link, g])
      )
    ).toEqual([]);
    expect(
      below(
        NON_TEXT,
        grounds(dark).map((g) => [border, g])
      )
    ).toEqual([]);
  });
});

/**
 * The two admin detail screens draw their own green header with inline styles, outside
 * `AppHeader`. They are checked by what they write on it: `ON_BRAND_GREEN`, a pair checked above.
 */
describe.each([
  'screens/admin-new-requests-screen/containers/ApplicationReviewScreen.tsx',
  'screens/admin-partners-screen/containers/PartnerDetailsScreen.tsx',
])('the hand-drawn header in %s', (file) => {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

  it('writes its title and back arrow in dark green, not white', () => {
    expect(source).not.toMatch(/isWebLayout \? hex\.text : 'white'/);
    expect(source).toMatch(/isWebLayout \? hex\.text : ON_BRAND_GREEN/);
    expect(source).toMatch(/name="arrow-back" size=\{20\} color=\{ON_BRAND_GREEN\}/);
  });
});

/**
 * Part 2 of the task: green text everywhere is held to the same rule as `Button`'s outline. There
 * were 161 green link texts in a class and about 40 in a `style`, each typed out where it was
 * used, so the rule is checked over the source rather than component by component.
 */
describe('green text in the source', () => {
  const ROOT = path.join(__dirname, '..');

  function walk(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      return /\.tsx?$/.test(entry.name) ? [full] : [];
    });
  }

  /** Code lines only: a comment may name a class without drawing it. */
  const sources = ['components', 'screens', 'navigation'].map((dir) =>
    walk(path.join(ROOT, dir)).map((full) => ({
      file: path.relative(ROOT, full).replace(/\\/g, '/'),
      lines: fs
        .readFileSync(full, 'utf8')
        .split('\n')
        .filter((text) => !/^\s*(\*|\/\/|\/\*|\{\/\*)/.test(text)),
    }))
  );

  function offenders(test: (line: string, before: string[]) => boolean): string[] {
    return sources
      .flat()
      .flatMap(({ file, lines }) =>
        lines.flatMap((line, i) => (test(line, lines.slice(Math.max(0, i - 3), i)) ? [file] : []))
      );
  }

  it('uses neither the brand green nor brand-600 as a text class (2.2:1 and 3.1:1 on white)', () => {
    expect(offenders((line) => /\btext-brand-(500|600)\b(?![/\d])/.test(line))).toEqual([]);
  });

  it('gives no Text a style colour of the brand green or brand-600 — it takes hex.link', () => {
    expect(
      offenders(
        (line, before) =>
          /\bcolor: [^,}]*?(\bBRAND_GREEN\b|'#00A85A'|'#00C870')/.test(line) &&
          !/backgroundColor|borderColor/.test(line) &&
          [...before, line].some((l) => l.includes('<Text'))
      )
    ).toEqual([]);
  });
});

/**
 * Part 3 of the task: what is written on a hand-built green fill is dark green, like `Button`'s
 * label, and what a screen writes into the green phone header follows the header (`onHeaderText`,
 * `hex.onHeader`). About 150 fills and 15 headers had white on the green, so the rule is checked
 * over the source: no `text-white` and no `color="white"` inside an element filled with the brand
 * green, nor inside a header's `headerChildren` or `rightAction`.
 */
describe('white on the green, in the source', () => {
  const ROOT = path.join(__dirname, '..');
  const WHITE = /\btext-white\b(?!\/)|color="(white|#fff|#ffffff|#FFFFFF)"/g;

  function walk(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      return entry.name.endsWith('.tsx') ? [full] : [];
    });
  }

  /** Where the JSX tag opened at `open` ends: just past its `>` or `/>`. */
  function tagEnd(src: string, open: number): { end: number; selfClosing: boolean } {
    let depth = 0;
    for (let i = open + 1; i < src.length; i++) {
      const c = src[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (depth === 0 && src.startsWith('/>', i)) return { end: i + 2, selfClosing: true };
      else if (depth === 0 && c === '>') return { end: i + 1, selfClosing: false };
    }
    return { end: src.length, selfClosing: true };
  }

  /** The source of the JSX element whose opening tag holds `at`, children included. */
  function elementAround(src: string, at: number): string | null {
    const open = src.lastIndexOf('<', at);
    const name = /^<([A-Z][\w.]*)/.exec(src.slice(open))?.[1];
    if (!name) return null;
    const { end, selfClosing } = tagEnd(src, open);
    if (at > end) return null; // the fill sits in a child, a comment or a variable, not this tag
    if (selfClosing) return src.slice(open, end);
    let nest = 1;
    const tags = new RegExp(`<(/?)${name.replace('.', '\\.')}\\b`, 'g');
    tags.lastIndex = end;
    for (let m = tags.exec(src); m; m = tags.exec(src)) {
      if (m[1] === '/') nest--;
      else if (!tagEnd(src, m.index).selfClosing) nest++;
      if (nest === 0) return src.slice(open, m.index);
    }
    return src.slice(open);
  }

  /** The `{…}` value of each header prop. */
  function headerBlocks(src: string): string[] {
    const blocks: string[] = [];
    for (const m of src.matchAll(/(headerChildren|rightAction|headerRight|leftAction)=\{/g)) {
      let depth = 1;
      let i = m.index! + m[0].length;
      for (; i < src.length && depth > 0; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') depth--;
      }
      blocks.push(src.slice(m.index, i));
    }
    return blocks;
  }

  const files = ['components', 'screens', 'navigation'].flatMap((dir) =>
    walk(path.join(ROOT, dir)).map((full) => ({
      file: path.relative(ROOT, full).replace(/\\/g, '/'),
      src: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'),
    }))
  );

  it('writes nothing in white on a brand-green fill', () => {
    const found: Record<string, number> = {};
    for (const { file, src } of files) {
      const fills = src.matchAll(
        /\bbg-brand-(500|600)\b(?![/\d])|backgroundColor:[^,}\n]*\bBRAND_GREEN\b/g
      );
      const seen = new Set<string>();
      for (const fill of fills) {
        const element = elementAround(src, fill.index!);
        if (!element || seen.has(element)) continue;
        seen.add(element);
        const n = (element.match(WHITE) ?? []).length;
        if (n) found[file] = (found[file] ?? 0) + n;
      }
    }
    expect(found).toEqual({
      // Its destructive button is red, and keeps white on red.
      'components/shared/AlertHost.tsx': 1,
    });
  });

  it("writes nothing in white into the phone header's own content", () => {
    const found: Record<string, number> = {};
    for (const { file, src } of files) {
      const n = headerBlocks(src).reduce((sum, b) => sum + (b.match(WHITE) ?? []).length, 0);
      if (n) found[file] = n;
    }
    expect(found).toEqual({
      // The unread counts on Home's message and bell icons are red badges, white on red.
      'screens/home-screen/containers/HomeScreen.tsx': 2,
    });
  });
});
