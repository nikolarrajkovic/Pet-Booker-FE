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

  it("covers a health record's files: the JMBG to cover, who sees them, when they go", () => {
    // FE-H3: Terms 9 asks to cover the JMBG before attaching a document; Privacy 2 lists the files,
    // 5 says only the owner sees them, 6 that a removed file is deleted within the hour (LAW-18).
    const pdf = /PDF/;
    expect(legal.termsS9Body).toMatch(pdf);
    expect(legal.termsS9Body.match(/JMBG/g)?.length).toBeGreaterThanOrEqual(2);
    for (const key of ['privacyS2Body', 'privacyS5Body', 'privacyS6Body']) {
      expect(legal[key]).toMatch({ en: /file/i, sr: /fajl/i, ru: /файл/i }[lang]!);
    }
    expect(legal.privacyS6Body).toMatch(
      { en: /within the hour/, sr: /u roku od sat vremena/, ru: /в течение часа/ }[lang]!
    );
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

  it('covers fostering in the Terms and the Privacy Policy (FE-FO2, LAW-23)', () => {
    // Terms 10 (a stay is the two members' arrangement) and Privacy 2, 4 and 6 (its data, its
    // reminders, when its texts are erased) name the temporary home in each language.
    const fosterWord = { en: /temporary home|stay/i, sr: /privremen/i, ru: /передержк/i }[lang]!;
    for (const key of ['termsS10Body', 'privacyS2Body', 'privacyS4Body', 'privacyS6Body']) {
      expect(legal[key]).toMatch(fosterWord);
    }
    // The stay's reminder is the week before (Community:Adoption:FosterEndingSoonDays).
    const week = { en: /a week before/i, sr: /nedelju dana pre/i, ru: /за неделю/i }[lang]!;
    expect(legal.privacyS4Body).toMatch(week);
  });

  it("states the adoption follow-ups' periods (FE-A8, LAW-21)", () => {
    // Terms 10: an unconfirmed listing leaves the list (Community:Adoption:UnconfirmedHiddenAfter).
    expect(legal.termsS10Body).toMatch(/45/);
    // Privacy 6: a taken-down listing's photos are kept 12 months (TakenDownEvidenceRetention),
    // beside the request text's 12 months, so the period is named twice.
    expect(legal.privacyS6Body.match(/12/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    const takenDown = { en: /take down/i, sr: /uklone/i, ru: /снятое модераторами/i }[lang]!;
    expect(legal.privacyS6Body).toMatch(takenDown);
  });
});

it('dates the version it is recorded as', () => {
  // Sign-up stores LEGAL_VERSION on the account, so a text change needs a new version.
  expect(LEGAL_VERSION.startsWith(LEGAL_UPDATED)).toBe(true);
});
