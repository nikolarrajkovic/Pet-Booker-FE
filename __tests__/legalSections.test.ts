import en from '../i18n/en';
import sr from '../i18n/sr';
import ru from '../i18n/ru';
import {
  LEGAL_SECTION_COUNTS,
  LEGAL_UPDATED,
  LEGAL_VERSION,
  type LegalDoc,
} from '../services/legal';

/**
 * The Terms of Service and Privacy Policy are numbered sections in i18n (`legal.{doc}S{n}Title` /
 * `Body`), rendered by `LegalDocument` up to `LEGAL_SECTION_COUNTS[doc]`. A section missing in one
 * language would show its key; a section past the count would never show at all. The Community
 * amendments (FE-L1–L3) insert sections, so the numbering is pinned here.
 */

const DICTIONARIES = { en, sr, ru } as const;
const DOCS: LegalDoc[] = ['terms', 'privacy'];

describe.each(Object.entries(DICTIONARIES))('%s legal texts', (lang, dict) => {
  const legal = dict.legal as Record<string, string>;

  it.each(DOCS)('has every numbered %s section, and none past the count', (doc) => {
    const count = LEGAL_SECTION_COUNTS[doc];
    for (let n = 1; n <= count; n++) {
      expect(legal[`${doc}S${n}Title`]).toMatch(new RegExp(`^${n}\\. \\S`));
      expect(legal[`${doc}S${n}Body`]?.trim()).toBeTruthy();
    }
    expect(legal[`${doc}S${count + 1}Title`]).toBeUndefined();
    expect(legal[`${doc}S${count + 1}Body`]).toBeUndefined();
  });

  it('describes the health records in the Terms and the Privacy Policy', () => {
    // FE-L2: Terms 9 (Community) and Privacy 2, 4, 5 and 6 name the health records.
    const healthWord = { en: /health record/i, sr: /zdravstven/i, ru: /медкарт/i }[lang]!;
    for (const key of [
      'termsS9Body',
      'privacyS2Body',
      'privacyS4Body',
      'privacyS5Body',
      'privacyS6Body',
    ]) {
      expect(legal[key]).toMatch(healthWord);
    }
  });

  it('covers adoption and the Community in the Terms and the Privacy Policy', () => {
    // FE-L1: Terms 10 (Adoption), and Privacy 2, 4, 5 and 6 name adoption.
    const adoptionWord = { en: /adopt/i, sr: /udomlj/i, ru: /пристро/i }[lang]!;
    for (const key of [
      'termsS10Body',
      'privacyS2Body',
      'privacyS4Body',
      'privacyS5Body',
      'privacyS6Body',
    ]) {
      expect(legal[key]).toMatch(adoptionWord);
    }
    // The Community section and both contact sections name the support address.
    for (const key of ['termsS9Body', 'termsS11Body', 'privacyS9Body']) {
      expect(legal[key]).toContain('{email}');
    }
    expect(legal.supportChannel?.trim()).toBeTruthy();
  });

  it('covers the forum in the Terms and the Privacy Policy', () => {
    // FE-L3: Terms 9 (Community) and Privacy 2, 4, 5 and 6 name the forum.
    const forumWord = { en: /forum/i, sr: /forum/i, ru: /форум/i }[lang]!;
    for (const key of [
      'termsS9Body',
      'privacyS2Body',
      'privacyS4Body',
      'privacyS5Body',
      'privacyS6Body',
    ]) {
      expect(legal[key]).toMatch(forumWord);
    }
    // A closed account's posts stay under the label the app shows for them (README D12).
    const deletedMember = (dict.community as Record<string, string>).deletedMember;
    expect(legal.termsS9Body).toContain(deletedMember);
    expect(legal.privacyS6Body).toContain(deletedMember);
    // The purge period the backend keeps (Community:Moderation:DeletedContentPurgeDays).
    expect(legal.privacyS6Body).toMatch(/30/);
  });
});

it('dates the version it is recorded as', () => {
  // Sign-up stores LEGAL_VERSION on the account, so a text change needs a new version.
  expect(LEGAL_VERSION.startsWith(LEGAL_UPDATED)).toBe(true);
});
