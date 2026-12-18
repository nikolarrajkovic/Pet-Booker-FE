import { addressLabel } from '../../../services/geocoding';
import LocationCard from '../../../components/shared/LocationCard';
import { areaName, providerPlace } from '../../../services/place-map';
import BookingCartPill from '../../../components/shared/BookingCartPill';
import React from 'react';
import { ScrollView, Text, View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useAuth } from '../../../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useResource } from '../../../hooks/useResource';
import { serviceDetailParams } from '../../../navigation/linking';
import { linkTo } from '../../../navigation/links';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import {
  priceSuffix,
  getServices,
  ServiceDto,
  serviceCurrency,
  serviceFromPrice,
} from '../../../services/services';
import { formatMoney } from '../../../services/currency';
import { getReviews, ReviewDto } from '../../../services/reviews';
import {
  ApprovalStatus,
  ModerationStatus,
  getServiceProvider,
  providerToViewModel,
} from '../../../services/service-providers';
import { useLocale } from '../../../context/LocaleContext';
import { addonLabel } from '../../../services/service-addons';
import { useTopInset } from '../../../hooks/useSafeAreaSpacing';
import type { ProviderViewModel } from '../../../services/service-providers';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { YEARS_OF_EXPERIENCE } from '../../../i18n/plural';

type ProviderDetailRouteParams = {
  /** The provider to show. Enough on its own: a link or a reload carries only this. */
  providerId?: number;
  /** A head start from the list it was opened from, so the page draws before its fetch lands. */
  provider?: ProviderViewModel;
};

// No stock-photo fallback — see the note in HomeScreen. A provider with no photo gets the paw
// placeholder rather than a hotlinked stock dog presented as their own premises.

// Stable empty defaults: a fresh `[]` per render would be a new dependency for every memo and
// effect downstream of them.
const EMPTY_SERVICES: ServiceDto[] = [];
const EMPTY_REVIEWS: ReviewDto[] = [];

export default function ProviderDetailScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const { goUp } = useAppNavigation();
  const { isLoggedIn } = useAuth();
  const route = useRoute<RouteProp<{ params: ProviderDetailRouteParams }, 'params'>>();
  // The id is what the URL (`/providers/:providerId`) carries; the view model is optional. Nothing
  // linked here before — the screen existed but no button opened it — and it needed the whole
  // view model passed in, so it could not be opened by id at all.
  const providerId = Number(route.params?.providerId ?? route.params?.provider?.id ?? 0);
  const { isDarkMode, bgColor, cardBg, textColor, subtextColor, borderColor, linkText } =
    useThemeColors();
  const topInset = useTopInset();
  const { t, tPlural, tEnum } = useLocale();

  // Both lists come from the shared cache, so this profile reflects a service the provider just
  // edited or a review that was just approved — it used to hold whatever it fetched the first
  // time it was opened, for as long as the screen stayed on the stack.
  const { data: services = EMPTY_SERVICES, isLoading: servicesLoading } = useResource(
    // Active ones only: a switched-off service isn't on offer, and this is a public page.
    ['services', { serviceProviderId: providerId, isActive: true }],
    () => getServices({ serviceProviderId: providerId, isActive: true }),
    { errorFallback: t('providerDetail.loadFailed') }
  );
  // Reviews are admin-moderated — only show approved ones publicly
  const { data: reviews = EMPTY_REVIEWS, isLoading: reviewsLoading } = useResource(
    ['reviews', { serviceProviderId: providerId, approvalStatus: ApprovalStatus.Approved }],
    () => getReviews({ serviceProviderId: providerId, approvalStatus: ApprovalStatus.Approved }),
    { errorFallback: t('providerDetail.loadFailed') }
  );
  // The provider record itself, for the About section — the view model this screen was opened
  // with can come from a list that did not carry it.
  const {
    data: providerRecord,
    isLoading: recordLoading,
    error: recordError,
  } = useResource(['service-providers', providerId], () => getServiceProvider(providerId), {
    enabled: providerId > 0,
  });
  const provider: ProviderViewModel | null =
    route.params?.provider ?? (providerRecord ? providerToViewModel(providerRecord) : null);
  if (!provider) {
    return (
      <View
        className={`flex-1 items-center justify-center ${bgColor} px-8`}
        style={{ paddingTop: topInset }}>
        {recordLoading || (providerId > 0 && !recordError) ? (
          <ActivityIndicator size="large" color={BRAND_GREEN} />
        ) : (
          <Text className={`text-center ${subtextColor}`}>{t('providerDetail.notFound')}</Text>
        )}
      </View>
    );
  }

  const about = providerRecord?.about ?? provider.about ?? null;
  const yearsOfExperience = providerRecord?.yearsOfExperience ?? provider.yearsOfExperience ?? null;
  const isLoading = servicesLoading || reviewsLoading;
  // An admin paused this partner: the page stays readable, but nothing on it can be booked.
  const isPaused = providerRecord?.moderationStatus === ModerationStatus.TimedOut;

  // Derive real rating + starting price from fetched data when available
  const avgRating = reviews.length
    ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
    : provider.rating;
  const reviewCount = reviews.length || provider.reviews;
  // The lowest figure a customer can actually be charged across this provider's services —
  // after any live discount, and taking the cheapest pricing option where a service defines them
  // (a base price is not purchasable then). See serviceFromPrice.
  const startingPrice = services.length
    ? Math.min(...services.map(serviceFromPrice))
    : provider.price;
  // All of a provider's services are priced in the same currency (the server converts every amount
  // to the caller's display currency), so the first service's stamp speaks for the "from" price.
  const providerCurrency = services[0]?.currency;
  // Where the partner is: their business address as a pin, else (their account address standing
  // in) an area around it with the town's name, never the street (`services/place-map.ts`). The
  // record carries both levels; a view model from a list only knows the effective one, so until
  // the record arrives the town is all that is said.
  const place = providerRecord ? providerPlace(providerRecord) : null;
  const area = areaName(place?.address ?? provider.address);
  const address =
    place?.precision === 'exact' && place.address
      ? addressLabel(place.address)
      : area
        ? t('placeMap.basedAround', { place: area })
        : null;

  return (
    <View className={`flex-1 ${bgColor}`} style={{ paddingTop: topInset }}>
      {/* Hero image */}
      <View className="relative">
        <ServicePhoto
          uri={provider.image}
          radiusClass="rounded-none"
          iconSize={48}
          className="h-64 w-full"
        />
        <TouchableOpacity
          accessibilityLabel={t('common.back')}
          accessibilityRole="button"
          // A partner's page has its own address, so it can be the first screen (a shared link).
          onPress={() => goUp('Home')}
          className="absolute left-4 top-12 h-10 w-10 items-center justify-center rounded-full bg-white"
          style={{
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
          }}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Header info */}
        <View className={`${gutter.px} py-5`}>
          <Text className={`text-2xl font-bold ${textColor}`}>{provider.name}</Text>
          <Text className={`mt-1 text-base ${linkText}`}>{provider.service}</Text>

          <View className="mt-3 flex-row items-center gap-4">
            {(avgRating > 0 || reviewCount > 0) && (
              <>
                <View className="flex-row items-center rounded-lg bg-brand-50 px-2 py-1">
                  <Ionicons name="star" size={16} color={BRAND_GREEN} />
                  <Text className="ml-1 font-semibold text-brand-700">
                    {avgRating > 0 ? avgRating.toFixed(1) : '—'}
                  </Text>
                </View>
                <Text className={subtextColor}>
                  {reviewCount}{' '}
                  {tPlural(reviewCount, {
                    one: 'serviceDetail.reviewSingular',
                    few: 'serviceDetail.reviewFew',
                    many: 'serviceDetail.reviewPlural',
                  })}
                </Text>
              </>
            )}
            {provider.verified && (
              <View className="flex-row items-center">
                <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} />
                <Text className={`ml-1 text-sm ${linkText}`}>{t('providerDetail.verified')}</Text>
              </View>
            )}
          </View>

          {address ? (
            <View className="mt-3 flex-row items-center">
              <Ionicons name="location-outline" size={18} color="#6B7280" />
              <Text className={`${subtextColor} ml-1 flex-1`}>{address}</Text>
            </View>
          ) : null}
        </View>

        {/* Pricing summary */}
        <View
          className={`${gutter.mx} mb-4 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'} rounded-2xl p-4`}>
          <Text className={`text-lg font-semibold ${textColor} mb-1`}>{t('shared.pricing')}</Text>
          {startingPrice > 0 ? (
            <View className="flex-row items-baseline">
              <Text className={`${subtextColor} mr-2`}>{t('shared.startingFrom')}</Text>
              <Text className={`text-3xl font-bold ${linkText}`}>
                {formatMoney(startingPrice, providerCurrency)}
              </Text>
            </View>
          ) : (
            <Text className={subtextColor}>{t('providerDetail.contactForPricing')}</Text>
          )}
        </View>

        {isPaused ? (
          <View
            accessibilityRole="alert"
            className={`mb-4 ${gutter.mx} flex-row items-center rounded-xl px-4 py-3`}
            style={{ backgroundColor: isDarkMode ? 'rgba(217,119,6,0.14)' : '#FFFBEB' }}>
            <Ionicons name="time-outline" size={18} color="#D97706" />
            <Text className={`ml-2 flex-1 text-sm ${textColor}`}>
              {t('moderation.providerPaused')}
            </Text>
          </View>
        ) : null}

        {/* About — in the partner's own words, from their application. */}
        {about || yearsOfExperience != null ? (
          <View className={`mb-4 ${gutter.px}`}>
            <Text className={`text-lg font-semibold ${textColor} mb-2`}>{t('shared.about')}</Text>
            {yearsOfExperience != null ? (
              <View className="mb-2 flex-row items-center">
                <Ionicons name="briefcase-outline" size={16} color={BRAND_GREEN} />
                <Text className={`${subtextColor} ml-2`}>
                  {tPlural(yearsOfExperience, YEARS_OF_EXPERIENCE)}
                </Text>
              </View>
            ) : null}
            {about ? <Text className={`${subtextColor} leading-6`}>{about}</Text> : null}
          </View>
        ) : null}
        {/* Location: general information about the partner, wherever their services happen. */}
        <View className={`mb-4 ${gutter.px}`}>
          <Text className={`text-lg font-semibold ${textColor} mb-3`}>{t('shared.location')}</Text>
          {place ? (
            <LocationCard places={[place]} title={provider.name} />
          ) : (
            <View
              className={`${isDarkMode ? 'bg-[#243447]' : 'bg-gray-50'} items-center rounded-2xl p-4`}>
              <View className="mb-2 h-12 w-12 items-center justify-center rounded-full bg-brand-100">
                <Ionicons name="location" size={24} color={BRAND_GREEN} />
              </View>
              <Text
                className={`${isDarkMode ? 'text-gray-300' : 'text-gray-700'} text-center font-medium`}>
                {recordLoading ? t('shared.loadingMap') : t('providerDetail.locationAfterBooking')}
              </Text>
            </View>
          )}
        </View>

        {/* Services or loading */}
        {isLoading ? (
          <View className="items-center py-8">
            <ActivityIndicator color={BRAND_GREEN} />
            <Text className={`text-sm ${subtextColor} mt-2`}>
              {t('providerDetail.loadingServices')}
            </Text>
          </View>
        ) : (
          <>
            {/* Services list — tap a service to book that specific service */}
            {services.length > 0 && (
              <View className={`mb-6 ${gutter.px}`}>
                <Text className={`text-lg font-semibold ${textColor} mb-1`}>
                  {t('providerDetail.services')}
                </Text>
                <Text className={`text-sm ${subtextColor} mb-3`}>
                  {t('providerDetail.tapToBook')}
                </Text>
                {services.map((svc, idx) => {
                  // No working hours yet: not bookable. Say so, and open the service page (which
                  // explains it) rather than a booking form with no slots — as Search and Home do.
                  const unavailable = svc.isBookable === false;
                  // A guest reads the service first; booking it asks them to sign in (G7). A link
                  // on the web, so a new tab can open it.
                  const link =
                    unavailable || !isLoggedIn
                      ? linkTo(navigation, 'ServiceDetail', serviceDetailParams(svc))
                      : linkTo(navigation, 'BookService', { serviceId: svc.id, service: svc });
                  return (
                    <TouchableOpacity
                      key={svc.id ?? idx}
                      {...(link as object)}
                      accessibilityRole="link"
                      className={`${cardBg} border ${borderColor} mb-3 rounded-2xl p-4`}>
                      <View className="flex-row items-start justify-between">
                        <View className="mr-3 flex-1">
                          <Text className={`font-semibold ${textColor}`}>
                            {svc.name ?? 'Service'}
                          </Text>
                          {svc.description || svc.about ? (
                            <Text className={`text-sm ${subtextColor} mt-1`}>
                              {svc.description ?? svc.about}
                            </Text>
                          ) : null}
                          {/* The extras this service offers, in the reader's language. */}
                          {(svc.additionalServices ?? [])
                            .filter((a) => a.isActive !== false)
                            .map((a) => (
                              <Text key={a.id ?? a.kind} className={`mt-1 text-xs ${linkText}`}>
                                {addonLabel(tEnum, a)}
                              </Text>
                            ))}
                        </View>
                        <View className="items-end">
                          <Text className={`text-base font-bold ${linkText}`}>
                            {formatMoney(serviceFromPrice(svc), serviceCurrency(svc))}
                            {priceSuffix(t, svc)}
                          </Text>
                          {unavailable ? (
                            <View className="mt-2 rounded-full bg-gray-100 px-4 py-1.5">
                              <Text className="text-xs font-bold text-gray-600">
                                {t('card.unavailable')}
                              </Text>
                            </View>
                          ) : (
                            <View className="mt-2 flex-row items-center rounded-full bg-brand-500 px-4 py-1.5">
                              <Ionicons name="calendar-outline" size={13} color={ON_BRAND_GREEN} />
                              <Text className="ml-1 text-xs font-bold text-brand-900">
                                {t('providerDetail.book')}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Reviews list */}
            {reviews.length > 0 && (
              <View className={`mb-6 ${gutter.px}`}>
                <Text className={`text-lg font-semibold ${textColor} mb-3`}>
                  {t('serviceDetail.reviewsCount', { count: reviewCount })}
                </Text>
                {reviews.slice(0, 5).map((review, idx) => (
                  <View
                    key={review.id ?? idx}
                    className={`${cardBg} border ${borderColor} mb-3 rounded-2xl p-4`}>
                    <View className="mb-2 flex-row items-center">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Ionicons
                          key={i}
                          name={i < review.rating ? 'star' : 'star-outline'}
                          size={14}
                          color="#F59E0B"
                        />
                      ))}
                    </View>
                    {review.title ? (
                      <Text className={`font-semibold ${textColor} mb-1`}>{review.title}</Text>
                    ) : null}
                    {review.comment ? (
                      <Text className={`text-sm ${subtextColor}`}>{review.comment}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      {/* What waits in the booking cart, while the next service is found. */}
      <BookingCartPill />
    </View>
  );
}
