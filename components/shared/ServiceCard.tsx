import React from 'react';
import { View, Text, TouchableOpacity, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../../hooks/useThemeColors';
import ServicePhoto from './ServicePhoto';
import { useLocale } from '../../context/LocaleContext';
import { formatMoney } from '../../services/currency';

type ServiceCardProps = {
  image: string;
  name: string;
  service: string;
  rating: number;
  reviews: number;
  distance?: string;
  price: number;
  /**
   * Currency the `price` is in, from the DTO that carried it (`ServiceDto.currency`).
   * Omit to fall back to the user's display preference.
   */
  currency?: string | null;
  /** " /hour", " /night"… for a service priced per unit (`priceSuffix`); empty per visit. */
  priceSuffix?: string;
  badge?: 'popular' | 'deal';
  /** Formatted discount (e.g. "3% OFF" / "5 € OFF") — shown on the deal badge. */
  dealAmount?: string;
  /**
   * Fill the container instead of the fixed 200px rail width.
   *
   * The fixed width is right for a horizontal rail, where the card's job is to be one of several
   * peeking off the edge of a phone screen. In a `ResponsiveGrid` cell it leaves the card floating
   * at the left of a 340px column with a gap beside it, so the grid reads as a ragged list rather
   * than a grid. The taller hero that comes with it keeps the image from looking squat once the
   * card is wide.
   */
  fill?: boolean;
  /** The service has no working hours (or is paused): shown, but marked as not bookable. */
  unavailable?: boolean;
  onPress: (event?: GestureResponderEvent) => void;
  /** The page it opens, on the web (`linkTo`): the card is then a link a new tab can open. */
  href?: string;
};

function ServiceCard({
  image,
  name,
  service,
  rating,
  reviews,
  distance,
  price,
  currency,
  priceSuffix: suffix = '',
  badge,
  dealAmount,
  fill = false,
  unavailable = false,
  onPress,
  href,
}: ServiceCardProps) {
  const { cardBg, textColor, subtextColor, borderColor } = useThemeColors();
  const { t } = useLocale();

  // A card is one control, but its content is a dozen scattered Texts and icons — read out
  // individually they arrive as "Boarding / Sitter / star / 4.5 / (12)", which is noise. Composing
  // one sentence here, and marking the subtree as a single element, makes the card announce the
  // same thing a sighted user takes from it at a glance.
  const label = [
    name,
    service,
    price > 0 ? t('card.a11yPriceFrom', { price: formatMoney(price, currency) }) : null,
    reviews > 0
      ? t('card.a11yRating', { rating: rating.toFixed(1), reviews })
      : t('card.a11yNoReviews'),
    badge === 'deal' ? (dealAmount ?? t('card.deal')) : null,
    badge === 'popular' ? t('card.popular') : null,
    distance,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <TouchableOpacity
      {...({ href } as object)}
      onPress={onPress}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={label}
      accessible
      className={`${cardBg} overflow-hidden rounded-2xl border ${borderColor}`}
      style={{ width: fill ? '100%' : 200 }}>
      {/* A placeholder sits behind the photo so a src that exists but never loads leaves a paw
          rather than a blank rectangle — see ServicePhoto. */}
      <ServicePhoto
        uri={image}
        thumbWidth={fill ? 960 : 480}
        radiusClass="rounded-none"
        iconSize={fill ? 34 : 26}
        className={`w-full ${fill ? 'h-44' : 'h-32'}`}>
        {/* Distance Badge */}
        {distance && (
          <View className="absolute left-2 top-2 flex-row items-center rounded-full bg-blue-500 px-3 py-1">
            <Ionicons name="location" size={12} color="white" />
            <Text className="ml-1 text-xs font-semibold text-white">{distance}</Text>
          </View>
        )}

        {/* Price Badge */}
        {price > 0 && (
          <View className="absolute right-2 top-2 rounded-full bg-brand-500 px-3 py-1">
            <Text className="text-xs font-bold text-brand-900">
              {formatMoney(price, currency)}
              {suffix || '+'}
            </Text>
          </View>
        )}

        {/* Popular Badge */}
        {badge === 'popular' && (
          <View className="absolute left-2 top-2 flex-row items-center rounded-full bg-amber-500 px-3 py-1">
            <Ionicons name="flame" size={12} color="white" />
            <Text className="ml-1 text-xs font-semibold text-white">{t('card.popular')}</Text>
          </View>
        )}

        {/* Deal Badge — shows the discount amount when known, else just "Deal" */}
        {badge === 'deal' && (
          <View className="absolute left-2 top-2 flex-row items-center rounded-full bg-red-500 px-3 py-1">
            <Ionicons name="pricetag" size={12} color="white" />
            <Text className="ml-1 text-xs font-semibold text-white">
              {dealAmount ?? t('card.deal')}
            </Text>
          </View>
        )}
      </ServicePhoto>

      <View className="p-3">
        <Text className={`font-semibold ${textColor} mb-1`} numberOfLines={1}>
          {name}
        </Text>
        {unavailable ? (
          <View className="mb-1 self-start rounded-full bg-gray-200 px-2 py-0.5">
            <Text className="text-[11px] font-semibold text-gray-600">{t('card.unavailable')}</Text>
          </View>
        ) : null}
        <Text className={`text-xs ${subtextColor} mb-2`} numberOfLines={1}>
          {service}
        </Text>

        <View className="flex-row items-center justify-between">
          {reviews > 0 ? (
            <View className="flex-row items-center">
              <Ionicons name="star" size={14} color="#FBBF24" />
              <Text className={`text-xs font-semibold ${textColor} ml-1`}>{rating.toFixed(1)}</Text>
              <Text className={`text-xs ${subtextColor} ml-1`}>({reviews})</Text>
            </View>
          ) : (
            // "★ 0.0 (0)" read as the worst possible rating; the search rows already say this.
            <Text className={`text-xs ${subtextColor}`}>{t('card.a11yNoReviews')}</Text>
          )}
          {distance && <Text className={`text-xs ${subtextColor}`}>{distance}</Text>}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(ServiceCard);
