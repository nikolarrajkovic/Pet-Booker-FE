import React, { useEffect } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { withProviders, setPlatform } from './test-utils';

/**
 * What a screen reader needs from every page (review 2026-12-16, §5, task T22): a name on every
 * text field (a placeholder is not one, and it is gone once something is typed), headings to move
 * by, the page's language, and toasts that are spoken and stay long enough to be read.
 */

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'Home', key: 'k', params: undefined }),
}));

jest.mock('../services/locale-storage', () => ({
  getLanguage: jest.fn(async () => null),
  saveLanguage: jest.fn(async () => {}),
}));

import PageHeader from '../components/shared/PageHeader';
import AppHeader from '../components/shared/AppHeader';
import SectionTitle from '../components/shared/SectionTitle';
import Rail from '../components/shared/Rail';
import { LocaleProvider, useLocale } from '../context/LocaleContext';
import { ToastProvider, useToast } from '../context/ToastContext';

function inLocale(ui: React.ReactElement) {
  return withProviders(<LocaleProvider>{ui}</LocaleProvider>);
}

afterEach(() => {
  setPlatform('ios');
  jest.useRealTimers();
});

// ── Text fields ──────────────────────────────────────────────────────────────────────────────

/** Every `<TextInput …>` opening tag under `dir`, with where it is. */
function textInputs(dir: string): { file: string; line: number; tag: string }[] {
  const found: { file: string; line: number; tag: string }[] = [];
  const walk = (d: string) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.tsx')) {
        const source = fs.readFileSync(full, 'utf8');
        for (const m of source.matchAll(/<TextInput\b/g)) {
          let i = m.index! + m[0].length;
          let depth = 0;
          while (i < source.length) {
            const c = source[i];
            if (c === '{') depth++;
            else if (c === '}') depth--;
            else if (depth === 0 && c === '>') break;
            i++;
          }
          found.push({
            file: path.relative(path.join(__dirname, '..'), full).replace(/\\/g, '/'),
            line: source.slice(0, m.index).split('\n').length,
            tag: source.slice(m.index, i),
          });
        }
      }
    }
  };
  walk(path.join(__dirname, '..', dir));
  return found;
}

describe('text fields', () => {
  /**
   * Named in the tag itself. A spread does not count: `{...form.field(name)}`, the props most
   * fields spread, carries the keyboard chain and no name, which is how a third of the forms
   * slipped through. A wrapper (`CurrencyInput`, a screen's `input()` helper) names its field
   * from a label it is given.
   */
  it('every one carries a name a screen reader announces, not just a placeholder', () => {
    const inputs = [...textInputs('components'), ...textInputs('screens')];
    const unnamed = inputs
      .filter(({ tag }) => !/accessibilityLabel=|aria-label=|aria-labelledby=/.test(tag))
      .map(({ file, line }) => `${file}:${line}`);

    expect(inputs.length).toBeGreaterThan(90);
    expect(unnamed).toEqual([]);
  });
});

// ── Headings ─────────────────────────────────────────────────────────────────────────────────

function headingOf(tree: ReturnType<typeof render>, text: string) {
  const node = tree.UNSAFE_getAllByType(Text).find((t) => t.props.children === text);
  if (!node) throw new Error(`No text "${text}"`);
  return { role: node.props.role, level: node.props['aria-level'] };
}

describe('headings', () => {
  it("the web design's page title is the page's h1", () => {
    const tree = render(inLocale(<PageHeader title="My bookings" showBackButton />));
    expect(headingOf(tree, 'My bookings')).toEqual({ role: 'heading', level: 1 });
  });

  it.each([
    ['alone', {}],
    ['beside a back button', { showBackButton: true }],
  ])("the phone header's title is the page's h1 (%s)", (_name, props) => {
    const tree = render(inLocale(<AppHeader title="My bookings" {...props} />));
    expect(headingOf(tree, 'My bookings')).toEqual({ role: 'heading', level: 1 });
  });

  it('a section title is an h2', () => {
    const tree = render(inLocale(<SectionTitle>Near you</SectionTitle>));
    expect(headingOf(tree, 'Near you')).toEqual({ role: 'heading', level: 2 });
  });

  it("a rail's title is a section title", () => {
    const tree = render(
      inLocale(
        <Rail title="Most popular">
          <View />
        </Rail>
      )
    );
    expect(headingOf(tree, 'Most popular')).toEqual({ role: 'heading', level: 2 });
  });
});

// ── The page's language ──────────────────────────────────────────────────────────────────────

describe("the page's language", () => {
  const realDocument = (global as any).document;
  afterEach(() => {
    (global as any).document = realDocument;
  });

  it.each([
    ['sr', 'sr-Latn'],
    ['ru', 'ru'],
    ['en', 'en'],
  ] as const)('follows the language chosen (%s → <html lang="%s">)', async (language, lang) => {
    setPlatform('web');
    (global as any).document = { documentElement: { lang: '' } };

    function Choose() {
      const { setLanguage } = useLocale();
      useEffect(() => setLanguage(language), [setLanguage]);
      return null;
    }
    render(inLocale(<Choose />));
    await act(async () => {});

    expect((global as any).document.documentElement.lang).toBe(lang);
  });
});

// ── Toasts ───────────────────────────────────────────────────────────────────────────────────

describe('toasts', () => {
  let toast: ReturnType<typeof useToast>;
  function Grab() {
    toast = useToast();
    return null;
  }
  function renderHost() {
    return render(
      inLocale(
        <ToastProvider>
          <Grab />
        </ToastProvider>
      )
    );
  }

  it('are shown in a live region, so a screen reader reads them out', () => {
    const tree = renderHost();
    const regions = tree.UNSAFE_getAllByType(View).filter((v) => v.props['aria-live']);
    expect(regions.map((v) => v.props['aria-live'])).toEqual(['polite']);
  });

  it('are announced on iOS, which has no live regions', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    renderHost();
    act(() => toast.showError('Could not save the booking.'));
    expect(announce).toHaveBeenCalledWith('Could not save the booking.');
    announce.mockRestore();
  });

  it('an error stays twice as long as a confirmation', () => {
    jest.useFakeTimers();
    const tree = renderHost();
    act(() => {
      toast.showError('Could not save the booking.');
      toast.showSuccess('Saved.');
    });

    act(() => jest.advanceTimersByTime(4600));
    expect(tree.queryByText('Saved.')).toBeNull();
    expect(tree.queryByText('Could not save the booking.')).not.toBeNull();

    act(() => jest.advanceTimersByTime(5500));
    expect(tree.queryByText('Could not save the booking.')).toBeNull();
  });
});
