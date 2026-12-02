import sr from '../i18n/sr';
import ru from '../i18n/ru';

/**
 * The Community wording rules (backend docs/community/README.md §5.7 and its glossary). Giving an
 * animal a new home is "udomljavanje" in Serbian and "пристройство" in Russian; "usvajanje",
 * "усыновление" and "удочерение" mean adopting a child and must never describe an animal. Serbian
 * is written in Latin script. The backend has the same test over its resources and e-mail templates
 * (`CommunityTerminologyTests`).
 */

const texts = (section: unknown): string[] =>
  typeof section === 'string'
    ? [section]
    : section && typeof section === 'object'
      ? Object.values(section).flatMap(texts)
      : [];

const CYRILLIC = /[Ѐ-ӿ]/;

describe('Serbian', () => {
  it('never says usvajanje', () => {
    const wrong = texts(sr).filter((text) => /usvaj|usvoj/i.test(text));
    expect(wrong).toEqual([]);
  });

  it.each(['community', 'adoption', 'agreement', 'health', 'forum', 'legal'])(
    'writes the %s section in Latin script',
    (section) => {
      const cyrillic = texts((sr as Record<string, unknown>)[section]).filter((text) =>
        CYRILLIC.test(text)
      );
      expect(cyrillic).toEqual([]);
    }
  );
});

describe('Russian', () => {
  it('never says усыновление or удочерение', () => {
    const wrong = texts(ru).filter((text) => /усынов|удочер/i.test(text));
    expect(wrong).toEqual([]);
  });
});
