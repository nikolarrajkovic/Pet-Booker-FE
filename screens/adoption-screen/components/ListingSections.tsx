import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import { PetSpecies } from '../../../services/pets';
import { AdoptionSituation, type AdoptionListingDto } from '../../../services/adoption-listings';
import { fosterProvisionLabels, isFosterListing, listingFacts } from '../adoptionFormat';

/** A section of the listing page: a header and its body. */
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { textColor } = useThemeColors();
  return (
    <View className="mb-5">
      <Text className={`mb-2 text-base font-bold ${textColor}`} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** The facts as chips that wrap: kind, breed, sex, age, age band, size, colour. */
export function ListingFacts({ listing, today }: { listing: AdoptionListingDto; today: string }) {
  const locale = useLocale();
  const { hex } = useThemeColors();
  return (
    <View className="mb-4 flex-row flex-wrap" style={{ gap: 6 }}>
      {listingFacts(locale, listing, today).map((fact) => (
        <View
          key={fact}
          style={{
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: hex.border,
          }}>
          <Text style={{ fontSize: 13, color: hex.text }}>{fact}</Text>
        </View>
      ))}
    </View>
  );
}

type Tri = { key: TranslationKey; value: boolean | null };

/** Yes / No / Not tested (or Unknown) rows, in words, never an icon alone. */
export function TriStateRows({ rows, unknownKey }: { rows: Tri[]; unknownKey: TranslationKey }) {
  const { t } = useLocale();
  const { textColor, subtextColor } = useThemeColors();
  return (
    <View style={{ gap: 6 }}>
      {rows.map((row) => (
        <View key={row.key} className="flex-row items-center justify-between">
          <Text className={`text-sm ${subtextColor}`}>{t(row.key)}</Text>
          <Text className={`text-sm font-semibold ${textColor}`}>
            {row.value == null
              ? t(unknownKey)
              : row.value
                ? t('adoption.triYes')
                : t('adoption.triNo')}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A tinted note with an icon (found animals, exotic species, the two standing reminders). */
export function Notice({
  icon,
  text,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  text: string;
}) {
  const { isDarkMode, textColor } = useThemeColors();
  return (
    <View
      className="mb-3 flex-row items-start rounded-xl px-3 py-3"
      style={{ backgroundColor: isDarkMode ? 'rgba(59,130,246,0.14)' : '#EFF6FF' }}>
      <Ionicons name={icon} size={18} color="#2563EB" style={{ marginTop: 1 }} />
      <Text className={`ml-2 flex-1 text-sm leading-5 ${textColor}`}>{text}</Text>
    </View>
  );
}

const EXOTIC: readonly number[] = [
  PetSpecies.Parrot,
  PetSpecies.Turtle,
  PetSpecies.Snake,
  PetSpecies.Other,
];

/**
 * A foster listing's own section (fostering.md §5.2): for about how long, what the lister provides,
 * and whether the carer may keep the animal at the end.
 */
export function FosterSection({ listing }: { listing: AdoptionListingDto }) {
  const locale = useLocale();
  const { t } = locale;
  const { textColor, subtextColor } = useThemeColors();
  if (!isFosterListing(listing)) return null;
  const provides = fosterProvisionLabels(locale, listing.fosterProvides ?? 0);
  const row = (label: string, value: string) => (
    <View className="flex-row items-start justify-between" style={{ gap: 12 }}>
      <Text className={`text-sm ${subtextColor}`}>{label}</Text>
      <Text className={`flex-1 text-right text-sm font-semibold ${textColor}`}>{value}</Text>
    </View>
  );
  return (
    <Section title={t('adoption.fosterSection')}>
      <View style={{ gap: 6 }}>
        {listing.fosterWeeks != null
          ? row(
              t('adoption.fosterHowLong'),
              locale.tPlural(
                listing.fosterWeeks,
                {
                  one: 'adoption.fosterAboutWeeksOne',
                  few: 'adoption.fosterAboutWeeksFew',
                  many: 'adoption.fosterAboutWeeks',
                },
                { n: listing.fosterWeeks }
              )
            )
          : null}
        {row(
          t('adoption.fosterProvidesLabel'),
          provides.length ? provides.join(', ') : t('adoption.fosterProvidesNothing')
        )}
        {listing.fosterMayAdopt != null
          ? row(
              t('adoption.fosterMayKeepLabel'),
              listing.fosterMayAdopt ? t('adoption.triYes') : t('adoption.triNo')
            )
          : null}
      </View>
    </Section>
  );
}

/** Everything the listing says about the animal, in reading order. */
export function ListingBody({ listing, today }: { listing: AdoptionListingDto; today: string }) {
  const { t, tEnum } = useLocale();
  const { subtextColor } = useThemeColors();
  const text = (value: string) => (
    <Text className={`text-sm leading-6 ${subtextColor}`}>{value}</Text>
  );
  const place = [listing.city, listing.municipality].filter(Boolean).join(', ');

  return (
    <View>
      <ListingFacts listing={listing} today={today} />
      <FosterSection listing={listing} />
      <Section title={t('adoption.about')}>{text(listing.description)}</Section>
      <Section title={t('adoption.temperament')}>
        <TriStateRows
          unknownKey="adoption.triNotTested"
          rows={[
            { key: 'adoption.goodWithChildren', value: listing.goodWithChildren },
            { key: 'adoption.goodWithDogs', value: listing.goodWithDogs },
            { key: 'adoption.goodWithCats', value: listing.goodWithCats },
            { key: 'adoption.houseTrained', value: listing.houseTrained },
          ]}
        />
      </Section>
      <Section title={t('adoption.health')}>
        <TriStateRows
          unknownKey="adoption.triUnknown"
          rows={[
            { key: 'adoption.vaccinated', value: listing.isVaccinated },
            { key: 'adoption.dewormed', value: listing.isDewormed },
            { key: 'adoption.sterilized', value: listing.isSterilized },
            { key: 'adoption.microchipped', value: listing.isMicrochipped },
          ]}
        />
        {listing.isMicrochipped ? (
          <Text className={`mt-2 text-xs ${subtextColor}`}>{t('adoption.chipDeclared')}</Text>
        ) : null}
        {listing.healthNotes ? <View className="mt-2">{text(listing.healthNotes)}</View> : null}
      </Section>
      <Section title={t('adoption.whereNow')}>
        {text(
          [tEnum('adoptionSituation', listing.situation, ''), place].filter(Boolean).join(' · ')
        )}
        {listing.situation === AdoptionSituation.FoundStray ? (
          <View className="mt-2">
            <Notice icon="search-outline" text={t('adoption.foundNotice')} />
          </View>
        ) : null}
      </Section>
      {EXOTIC.includes(listing.species) ? (
        <Notice icon="document-text-outline" text={t('adoption.exoticAdopterNotice')} />
      ) : null}
      {listing.adopterRequirements ? (
        <Section title={t('adoption.giverConditions')}>{text(listing.adopterRequirements)}</Section>
      ) : null}
    </View>
  );
}

/**
 * The two standing reminders: a commitment for life (on a foster listing: write down together what
 * you agree, as no fostering agreement exists), and never pay anything.
 */
export function ListingNotices({ foster = false }: { foster?: boolean }) {
  const { t } = useLocale();
  return (
    <View>
      {foster ? (
        <Notice icon="document-text-outline" text={t('adoption.fosterAgreeNotice')} />
      ) : (
        <Notice icon="heart-outline" text={t('adoption.responsibleNotice')} />
      )}
      <Notice icon="shield-checkmark-outline" text={t('adoption.noPaymentNotice')} />
    </View>
  );
}
