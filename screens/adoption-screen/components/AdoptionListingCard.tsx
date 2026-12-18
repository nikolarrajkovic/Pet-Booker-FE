import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { speciesLabel } from '../../../services/pets';
import type { AdoptionListingDto } from '../../../services/adoption-listings';
import {
  ageLabel,
  fosterProvisionLabels,
  isFosterListing,
  listingBadges,
  type BadgeTone,
} from '../adoptionFormat';
import BadgePill from './BadgePill';

type Props = {
  listing: AdoptionListingDto;
  today: string;
  href?: string;
  onPress: (event?: any) => void;
};

/**
 * One listing in the public list: the whole card is a link to its page, with nothing pressable
 * inside it. Photo with its badges, the title, what the animal is, its age and size, the place.
 */
function AdoptionListingCard({ listing, today, href, onPress }: Props) {
  const locale = useLocale();
  const { tEnum } = locale;
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();

  const badges = listingBadges(locale, listing, today);
  const kind = [
    speciesLabel(tEnum, listing.species, listing.speciesDetail),
    listing.breed?.trim(),
    listing.sex ? tEnum('sex', listing.sex, '') : '',
  ].filter(Boolean);
  const age = [
    ageLabel(locale, listing.birthDate, listing.isBirthDateEstimated, today),
    listing.size != null ? tEnum('adoptionSize', listing.size, '') : '',
  ].filter(Boolean);
  const place = [listing.city, listing.municipality].filter(Boolean).join(', ');
  // A foster listing says how long and what the lister provides (fostering.md §5.2).
  const foster = isFosterListing(listing)
    ? {
        weeks:
          listing.fosterWeeks != null
            ? locale.tPlural(
                listing.fosterWeeks,
                {
                  one: 'adoption.fosterNeedsWeeksOne',
                  few: 'adoption.fosterNeedsWeeksFew',
                  many: 'adoption.fosterNeedsWeeks',
                },
                { n: listing.fosterWeeks }
              )
            : '',
        provides: fosterProvisionLabels(locale, listing.fosterProvides ?? 0),
      }
    : null;
  const label = [
    listing.name ?? listing.title,
    ...kind,
    ...age,
    place,
    foster?.weeks ?? '',
    foster?.provides.length
      ? locale.t('adoption.fosterProvidesLine', { list: foster.provides.join(', ') })
      : '',
    ...badges.map((b) => b.label),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      {...(href ? { href } : {})}
      onPress={onPress}
      style={({ hovered }: any) => ({ opacity: hovered ? 0.92 : 1, marginBottom: 12 })}
      className={`overflow-hidden rounded-2xl border ${cardBg} ${borderColor}`}>
      <ServicePhoto
        uri={listing.photoUrl}
        fit="cover"
        thumbWidth={480}
        radiusClass="rounded-none"
        style={{ width: '100%', aspectRatio: 4 / 3 }}>
        {badges.length > 0 ? (
          <View className="absolute left-2 top-2 flex-row flex-wrap" style={{ gap: 6 }}>
            {badges.map((b) => (
              <BadgePill key={b.key} tone={b.tone as BadgeTone} label={b.label} />
            ))}
          </View>
        ) : null}
      </ServicePhoto>
      <View className="p-3">
        <Text className={`text-base font-semibold ${textColor}`} numberOfLines={2}>
          {listing.title}
        </Text>
        {kind.length ? (
          <Text className={`mt-1 text-sm ${subtextColor}`} numberOfLines={1}>
            {kind.join(' · ')}
          </Text>
        ) : null}
        {age.length ? (
          <Text className={`text-sm ${subtextColor}`} numberOfLines={1}>
            {age.join(' · ')}
          </Text>
        ) : null}
        {place ? (
          <View className="mt-1 flex-row items-center">
            <Ionicons name="location-outline" size={14} color="#9CA3AF" />
            <Text className={`ml-1 flex-1 text-sm ${subtextColor}`} numberOfLines={1}>
              {place}
            </Text>
          </View>
        ) : null}
        {foster?.weeks ? (
          <View className="mt-1 flex-row items-start">
            <Ionicons name="time-outline" size={14} color="#9CA3AF" />
            <Text className={`ml-1 flex-1 text-sm ${textColor}`} numberOfLines={2}>
              {foster.weeks}
            </Text>
          </View>
        ) : null}
        {foster?.provides.length ? (
          <View className="mt-1 flex-row items-start">
            <Ionicons name="checkmark-circle-outline" size={14} color="#9CA3AF" />
            <Text className={`ml-1 flex-1 text-sm ${subtextColor}`} numberOfLines={2}>
              {locale.t('adoption.fosterProvidesLine', { list: foster.provides.join(', ') })}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(AdoptionListingCard);
