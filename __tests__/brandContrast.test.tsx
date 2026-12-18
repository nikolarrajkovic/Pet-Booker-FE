import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { render } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Green text on the page must be readable (review 2026-12-16, T22).
 *
 * Green link text on white was about 3.1:1; WCAG AA asks 4.5:1 for text, and 3:1 for a control's
 * outline. This test reads the colour classes the components really render, looks each one up in
 * the Tailwind palette, and computes the contrast, so a palette or class change that makes the
 * text unreadable again fails here and not in a user's eyes.
 *
 * Text ON the green is not held to it: the owner chose to keep white there, as before T22
 * (2026-12-18), so the fills, the phone header and the sign-in band are not checked.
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
import { BRAND, themeColors } from '../hooks/useThemeColors';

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

afterEach(() => {
  mockDark = false;
});

describe('the palette constants', () => {
  it('mirror the brand-* tokens in tailwind.config.js', () => {
    for (const [shade, hex] of Object.entries(BRAND)) {
      expect({ shade, hex }).toEqual({ shade, hex: PALETTE[shade] });
    }
  });
});

describe.each([false, true])('Button (dark mode: %s)', (dark) => {
  function rendered(variant: 'outline' | 'ghost') {
    mockDark = dark;
    const tree = render(<Button text="Continue" variant={variant} onPress={() => {}} />);
    const touchable = tree.UNSAFE_getByType(TouchableOpacity);
    const label = tree.UNSAFE_getAllByType(Text).find((t) => t.props.children === 'Continue')!;
    return { box: touchable.props.className as string, text: label.props.className as string };
  }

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
 * Green text everywhere is held to the same rule as `Button`'s outline. There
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
