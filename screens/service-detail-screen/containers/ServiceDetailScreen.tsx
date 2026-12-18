import { addressLabel } from '../../../services/geocoding';
import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
  type ViewStyle,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { linkTo } from '../../../navigation/links';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useCurrency } from '../../../hooks/useCurrency';
import { useLocale } from '../../../context/LocaleContext';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import BookingCartPill from '../../../components/shared/BookingCartPill';
import StickyFooter from '../../../components/shared/StickyFooter';
import { useResponsive } from '../../../hooks/useResponsive';
import {
  priceSuffix,
  getService,
  ServiceDto,
  effectiveOptionPrice,
  serviceAsksDeposit,
  serviceCurrency,
} from '../../../services/services';
import { ReviewDto } from '../../../services/reviews';
import ServiceReviews from '../../../components/shared/ServiceReviews';
import {
  resolveImageUrl,
  ApprovalStatus,
  getServiceProvider,
  providerAddress,
  ServiceProviderDto,
} from '../../../services/service-providers';
import {
  getEnabledServiceAddons,
  addonLabel,
  addonPriceLabel,
  isPerDistance,
} from '../../../services/service-addons';
import {
  schedulesToWorkingHours,
  durationDisplayLabel,
  isOvernightHours,
} from '../../my-services-screen/serviceModel';
import { PetSpecies } from '../../../services/pets';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { YEARS_OF_EXPERIENCE } from '../../../i18n/plural';
import { useRequireSignIn } from '../../../hooks/useRequireSignIn';
import LocationCard from '../../../components/shared/LocationCard';
import { Venue, areaName, servicePlace, serviceLocationRole } from '../../../services/place-map';

// The booker reads everything about ONE specific service here, then taps
// "Book Now" to proceed.
//
// Two ways in, because this screen is also the app's one deep-linkable page:
//   * from Home/Search, carrying the whole `service` — renders immediately, then
//     re-fetches for the parts a list read leaves out (the service's own reviews).
//   * from the URL `/services/:serviceId`, carrying only an id — nothing to render
//     until the fetch lands, so it shows a spinner first.
// Either way the mount fetch is the same call, so the id-only path costs nothing extra.
// `date`: the day a search was filtered to, passed on to the booking form (serviceDetailParams).
type ServiceDetailRouteParams = { service?: ServiceDto; serviceId?: number; date?: string };

// Prefer the effective price (after any applied discount) the API returns.
const servicePrice = (s: ServiceDto) => s.price ?? s.pricing?.basePrice ?? 0;

/**
 * Whether a day's window covers the whole day. The backend stores an all-day schedule as
 * `00:00:00`–`23:59:59`, which surfaces as midnight to "24:00" — a range readers parse as a bug
 * rather than as "always open", so the caller swaps in a phrase instead.
 */
const isAllDay = (start: string, end: string) =>
  start.startsWith('00:00') && (end.startsWith('24:00') || end.startsWith('23:59'));

// Map an acceptedSpecies FLAGS value into species.* translation keys (127 = All → []).
const speciesKeys = (flags?: number): string[] => {
  if (flags == null || flags === PetSpecies.All) return [];
  const out: string[] = [];
  if (flags & PetSpecies.Dog) out.push('species.dogs');
  if (flags & PetSpecies.Cat) out.push('species.cats');
  if (flags & PetSpecies.Parrot) out.push('species.parrots');
  if (flags & PetSpecies.Turtle) out.push('species.turtles');
  if (flags & PetSpecies.Snake) out.push('species.snakes');
  if (flags & PetSpecies.Other) out.push('species.others');
  return out;
};

export default function ServiceDetailScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  // A guest reads everything here; booking and messaging ask them to sign in first and bring
  // them back to this page (app review G7).
  const requireSignIn = useRequireSignIn();
  const route = useRoute<RouteProp<{ params: ServiceDetailRouteParams }, 'params'>>();
  const { service, serviceId, date: searchedDate } = route.params ?? {};
  // The id is what identifies the screen; a passed `service` is just a head start on rendering.
  const id = service?.id ?? serviceId ?? null;
  const { width: windowWidth } = useWindowDimensions();
  const { isWebLayout } = useResponsive();

  // The paged gallery sizes each photo to one "page": the window on a phone. On the web design the
  // gallery measures its own card (onLayout → galleryWidth) — this is only the first frame's guess.
  const screenWidth = windowWidth;
  const {
    isDarkMode,
    bgColor: contentBg,
    cardBg,
    textColor,
    subtextColor,
    borderColor,
    linkText,
    onHeaderText,
  } = useThemeColors();
  const { t, tPlural, tEnum } = useLocale();

  const [selectedService, setSelectedService] = useState<ServiceDto | null>(service ?? null);
  const [provider, setProvider] = useState<ServiceProviderDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);
  // The gallery pages by its own width. On the web design that is the details card beside the
  // booking panel, so it is measured rather than derived from the window.
  const [galleryWidth, setGalleryWidth] = useState<number | null>(null);
  // The web details card's width: the photo sits beside the summary when there is room for both.
  const [cardWidth, setCardWidth] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadFailed(false);
      try {
        // The service GET carries details/schedules/pricing/photos/discounts and the
        // service's own reviews. Fails soft when we were handed a service — the lean
        // route-param one still renders (without reviews).
        const fullService = id != null ? await getService(id).catch(() => null) : null;
        if (cancelled) return;
        if (fullService) setSelectedService(fullService);
        // Arrived by URL with nothing to fall back on: an unknown or unapproved id
        // is a dead link, so say so rather than rendering an empty page.
        else if (!service) {
          setLoadFailed(true);
          return;
        }

        // Who runs it is a SECOND call: a service read carries only `serviceProviderId`,
        // never the provider record (there is no embed — the booking and review reads are
        // the ones that carry a slim provider). Fail-soft, because the provider card and
        // the verified badge are the only things that depend on it — the rest of the page
        // is the service itself.
        const providerId = fullService?.serviceProviderId ?? service?.serviceProviderId;
        if (providerId != null) {
          const dto = await getServiceProvider(providerId).catch(() => null);
          if (!cancelled && dto) setProvider(dto);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, service]);

  // Prices belong to the service's provider, so they render in the service's currency.
  // Resolved before the early return below — a hook cannot sit behind one.
  const { money } = useCurrency(serviceCurrency(selectedService));

  // Deep-linked and still fetching: there is genuinely nothing to draw yet.
  if (!selectedService) {
    return (
      <ScreenLayout>
        <View className="flex-1 items-center justify-center p-8">
          {isLoading && !loadFailed ? (
            <ActivityIndicator size="large" color="#00A85A" />
          ) : (
            <Text className={`text-center ${subtextColor}`}>{t('serviceDetail.notFound')}</Text>
          )}
        </View>
      </ScreenLayout>
    );
  }

  const svc = selectedService;
  // No working hours (or paused): nothing can be booked, so "Book Now" would only dead-end on the
  // next screen. The message button stays — asking when they will be available is reasonable.
  const unavailable = svc.isBookable === false;
  // Why it can't be booked: a provider paused by an admin, or no working hours. Theme-aware: it
  // was a light grey box with dark text on the dark theme's page too.
  const unavailableBox = (className: string) => (
    <View
      className={`flex-row items-center rounded-xl px-4 py-3 ${isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'} ${className}`}>
      <Ionicons name="time-outline" size={18} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
      <Text className={`ml-2 flex-1 text-sm ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>
        {svc.isProviderPaused ? t('moderation.providerPaused') : t('serviceDetail.unavailableNote')}
      </Text>
    </View>
  );
  // Embedded reviews are service-level and carry every moderation status —
  // this is a public screen, so show only the approved ones.
  const reviews: ReviewDto[] = (svc.reviews ?? []).filter(
    (r) => r.approvalStatus === ApprovalStatus.Approved
  );
  // All service photos for the gallery, profile photo (isSelected) first, then
  // the rest in order. Falls back to the precomputed imageUrl when there are no
  // photo records.
  const photoUris = (() => {
    const photos = svc.photos ?? [];
    const profile = photos.find((p) => p.isSelected) ?? photos[0];
    const ordered = profile ? [profile, ...photos.filter((p) => p !== profile)] : photos;
    const uris = ordered.map((p) => resolveImageUrl(p.src)).filter(Boolean);
    if (uris.length === 0) {
      const fallback = resolveImageUrl(svc.imageUrl);
      return fallback ? [fallback] : [];
    }
    return uris;
  })();
  const serviceTypeLabel =
    svc.basicServiceName ?? (svc.type != null ? tEnum('serviceProviderType', svc.type) : '');

  // Provider profile photo — same rule as everywhere else: the selected one, else the first.
  const providerAvatar = (() => {
    const photos = provider?.photos ?? [];
    const chosen = photos.find((p) => p.isSelected) ?? photos[0];
    return chosen?.src ? resolveImageUrl(chosen.src) : '';
  })();

  // Service-level rating (falls back to the provider average / fetched reviews).
  const rating =
    svc.rating ??
    provider?.ratingAvg ??
    (reviews.length
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : 0);
  // The partner's approved reviews, which is what the stars average and what the list below shows
  // (finding 37). The header used to count the service's own while the stars were the partner's,
  // so "No reviews yet" sat beside 4.9 stars.
  const reviewCount = svc.totalRatingNumber ?? reviews.length;

  // Pricing options (duration/price variants): the header shows "from" the
  // cheapest option's effective price; the full list gets its own section and
  // the booker picks one on the Book Service screen. Option-less services keep
  // the classic single base/effective price.
  const pricingOptions = svc.pricingOptions ?? [];
  const hasOptions = pricingOptions.length > 0;
  const cheapestOption = hasOptions
    ? pricingOptions.reduce((min, o) =>
        effectiveOptionPrice(svc, o) < effectiveOptionPrice(svc, min) ? o : min
      )
    : null;
  const base = cheapestOption ? cheapestOption.price : (svc.pricing?.basePrice ?? 0);
  const effective = cheapestOption ? effectiveOptionPrice(svc, cheapestOption) : servicePrice(svc);
  const hasDiscount = base > 0 && effective < base;

  const addons = getEnabledServiceAddons(svc);
  const workingHours = schedulesToWorkingHours(svc.schedules);
  const openDays = Object.entries(workingHours).filter(([, h]) => h.enabled);
  const species = speciesKeys(svc.details?.acceptedSpecies);

  // Where this service happens: its own address, else its provider's business address, else the
  // provider's account address (resolved by the server as effectiveAddress). How much of it a
  // customer sees, and how prominently, is `services/place-map.ts`: a place the pet goes to (a
  // hotel, boarding, a salon) gets its map first on the page; a service that comes to the
  // customer (a walk, a pet taxi) gets one line, and its partner's page carries the map.
  const where = svc.effectiveAddress ?? svc.address ?? providerAddress(provider);
  const place = servicePlace(svc, provider);
  const locationRole = serviceLocationRole(svc);
  const area = areaName(where);
  const basedAround = area ? t('placeMap.basedAround', { place: area }) : null;
  // The one line under the title (web) and the partner's name: the address where the pet goes
  // and the partner published it; else the town, never the street.
  const address =
    locationRole === 'mobile'
      ? [t('placeMap.comesToYou'), basedAround].filter(Boolean).join(' · ')
      : place?.precision === 'exact' && where
        ? addressLabel(where)
        : area
          ? t('placeMap.around', { place: area })
          : null;

  // Extra facts worth surfacing before booking (only the ones the service sets).
  const facts: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [];
  const d = svc.details;
  if (d?.minDurationMinutes || d?.maxDurationMinutes) {
    const min = d.minDurationMinutes ?? 0;
    const max = d.maxDurationMinutes ?? 0;
    facts.push({
      icon: 'time-outline',
      label:
        min && max
          ? t('serviceDetail.sessionsRange', { min, max })
          : min
            ? t('serviceDetail.sessionsMin', { min })
            : t('serviceDetail.sessionsMax', { max }),
    });
  }
  if (d?.minWeightKg || d?.maxWeightKg) {
    const min = d.minWeightKg ?? 0;
    const max = d.maxWeightKg ?? 0;
    facts.push({
      icon: 'barbell-outline',
      label:
        min && max
          ? t('serviceDetail.kgRange', { min, max })
          : min
            ? t('serviceDetail.kgMin', { min })
            : t('serviceDetail.kgMax', { max }),
    });
  }
  if (d?.supportsLiveTracking)
    facts.push({ icon: 'navigate-outline', label: t('serviceDetail.liveTracking') });
  if (d?.leadTimeHours)
    facts.push({
      icon: 'hourglass-outline',
      label: t('serviceDetail.bookAhead', { hours: d.leadTimeHours }),
    });
  // What booking it commits the customer to, before they start the form: the deposit, and when
  // cancelling stops being free. Both were only said on the last step of the checkout.
  const pricing = svc.pricing;
  const asksDeposit = serviceAsksDeposit(svc);
  if (asksDeposit && pricing)
    facts.push({
      icon: 'wallet-outline',
      label:
        pricing.isEscrowPercentEnabled && pricing.escrowPercent != null
          ? t('serviceDetail.depositPercent', { percent: pricing.escrowPercent })
          : t('serviceDetail.depositFixed', { amount: money(pricing.escrowAmount ?? 0) }),
    });
  facts.push({
    icon: 'shield-checkmark-outline',
    label: asksDeposit ? t('serviceDetail.cancelDeposit') : t('serviceDetail.cancelFree'),
  });
  // How it is paid and where it happens (app review 2026-11-13, findings 22 and 26).
  const payments = d?.acceptedPayments || 3;
  if (payments !== 3)
    facts.push({
      icon: payments === 1 ? 'card-outline' : 'cash-outline',
      label: payments === 1 ? t('serviceDetail.cardOnly') : t('serviceDetail.cashOnly'),
    });
  if (d?.venue === 1 || d?.venue === 2)
    facts.push({
      icon: 'home-outline',
      label:
        d.venue === 1 ? t('serviceDetail.atYourPlace') : t('serviceDetail.atYourPlaceOrTheirs'),
    });

  const onBook = () =>
    requireSignIn(() =>
      (navigation as any).navigate('BookService', {
        serviceId: selectedService.id,
        service: selectedService,
        ...(searchedDate ? { date: searchedDate } : {}),
      })
    );

  // Opens (or reuses) the thread with this provider. The service is passed along so the
  // provider sees what the question is about; ChatScreen does the get-or-create.
  const onMessage = () => {
    if (!svc.serviceProviderId) return;
    requireSignIn(() => openChat());
  };
  const openChat = () => {
    (navigation as any).navigate('Chat', {
      serviceProviderId: svc.serviceProviderId,
      serviceId: svc.id ?? null,
      providerName: provider?.name ?? undefined,
      providerAvatar: resolveImageUrl(
        provider?.photos?.find((p) => p.isSelected)?.src ?? provider?.photos?.[0]?.src
      ),
      subtitle: svc.name ?? undefined,
    });
  };

  // Render helper (not a nested component) so subtrees don't remount each render.
  const section = (title: string, content: React.ReactNode) => (
    <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
      <Text className={`text-lg font-semibold ${textColor} mb-3`}>{title}</Text>
      {content}
    </View>
  );

  // The page body. On a phone it is the screen, with Book Now pinned below; on the web design it
  // is a card beside the booking panel, so the price and Book Now stay in view while reading —
  // they used to sit ~1,750px down, at the end of a column stretched across the window.
  const pageWidth = galleryWidth ?? screenWidth;
  // 4:3, capped. The gallery used to be a fixed 224px band — on the 780px desktop card that is
  // 3.5:1, so a portrait phone photo kept a third of its height. ServicePhoto now shows the whole
  // photo (blurred fill around it), and a taller frame gives it room to be seen.
  const galleryHeight = Math.round(Math.min(pageWidth * 0.75, isWebLayout ? 440 : 340));
  const phoneGallery = (
    <>
      {/* Photo gallery — profile photo first, swipe through the rest */}
      {photoUris.length > 0 ? (
        <View onLayout={(e) => setGalleryWidth(e.nativeEvent.layout.width)}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
              setActivePhoto(Math.round(e.nativeEvent.contentOffset.x / pageWidth))
            }>
            {photoUris.map((uri, i) => (
              <ServicePhoto
                key={i}
                uri={uri}
                radiusClass="rounded-none"
                iconSize={48}
                style={{ width: pageWidth, height: galleryHeight }}
              />
            ))}
          </ScrollView>
          {photoUris.length > 1 && (
            <View className="absolute bottom-3 left-0 right-0 flex-row items-center justify-center gap-1.5">
              {photoUris.map((_, i) => (
                <View
                  key={i}
                  className={`h-2 rounded-full ${i === activePhoto ? 'w-5 bg-white' : 'w-2 bg-white/60'}`}
                />
              ))}
            </View>
          )}
        </View>
      ) : (
        <View
          className={`h-56 w-full ${isDarkMode ? 'bg-gray-800' : 'bg-gray-200'} items-center justify-center`}>
          <Ionicons name="paw" size={48} color="#9CA3AF" />
        </View>
      )}
    </>
  );

  /**
   * The web design's photo: the whole photo in a 4:3 frame beside the summary, with the others as
   * thumbnails under it. It used to be a banner the width of the card (780×440 at 1440px), which
   * letterboxed every photo a phone takes: a landscape one between two blurred bars, a portrait
   * one as a strip down the middle of a mostly blurred frame.
   */
  const webGallery = (
    <View>
      <ServicePhoto
        uri={photoUris[activePhoto] ?? photoUris[0]}
        iconSize={48}
        style={{ width: '100%', aspectRatio: 4 / 3 }}
      />
      {photoUris.length > 1 ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {photoUris.map((uri, i) => (
            <TouchableOpacity
              key={i}
              accessibilityRole="button"
              accessibilityLabel={t('serviceDetail.photoN', { n: i + 1, total: photoUris.length })}
              aria-pressed={i === activePhoto}
              onPress={() => setActivePhoto(i)}
              className={`rounded-xl border-2 p-0.5 ${
                i === activePhoto ? 'border-brand-500' : 'border-transparent'
              }`}>
              <ServicePhoto
                uri={uri}
                fit="cover"
                thumbWidth={240}
                radiusClass="rounded-lg"
                iconSize={18}
                style={{ width: 64, height: 64 }}
              />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );

  const speciesContent =
    species.length === 0 ? (
      <Text className={subtextColor}>{t('serviceDetail.allPetsWelcome')}</Text>
    ) : (
      <View className="flex-row flex-wrap gap-2">
        {species.map((s) => (
          <View
            key={s}
            className={`rounded-full px-3 py-1.5 ${isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'}`}>
            <Text className={`text-sm ${textColor}`}>{t(s as any)}</Text>
          </View>
        ))}
      </View>
    );
  const factsContent = (
    <View className="flex-row flex-wrap gap-2">
      {facts.map((f) => (
        <View
          key={f.label}
          className={`flex-row items-center rounded-xl px-3 py-2 ${isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'}`}>
          <Ionicons name={f.icon} size={16} color={BRAND_GREEN} />
          <Text className={`text-sm ${textColor} ml-2`}>{f.label}</Text>
        </View>
      ))}
    </View>
  );

  const titleBlock = (
    <>
      <Text className={`${isWebLayout ? 'text-3xl' : 'text-2xl'} font-bold ${textColor}`}>
        {svc.name ?? 'Service'}
      </Text>
      {serviceTypeLabel ? (
        <Text className={`mt-1 text-base ${linkText}`}>{serviceTypeLabel}</Text>
      ) : null}

      <View className="mt-3 flex-row flex-wrap items-center gap-x-4 gap-y-2">
        {rating > 0 && (
          <View className="flex-row items-center">
            <View className="flex-row items-center rounded-lg bg-brand-50 px-2 py-1">
              <Ionicons name="star" size={16} color={BRAND_GREEN} />
              <Text className="ml-1 font-semibold text-brand-700">{rating.toFixed(1)}</Text>
            </View>
            <Text className={`${subtextColor} ml-2`}>
              {reviewCount}{' '}
              {tPlural(reviewCount, {
                one: 'serviceDetail.reviewSingular',
                few: 'serviceDetail.reviewFew',
                many: 'serviceDetail.reviewPlural',
              })}
            </Text>
          </View>
        )}
        {provider?.isApproved && (
          <View className="flex-row items-center">
            <Ionicons name="checkmark-circle" size={16} color={BRAND_GREEN} />
            <Text className={`ml-1 text-sm ${linkText}`}>
              {t('serviceDetail.verifiedProvider')}
            </Text>
          </View>
        )}
      </View>

      {!isWebLayout && (
        // "starting from 1,200 RSD": the label leads, in every language. As a suffix it read
        // "1,200 RSD starting from" (and "1 200 RSD от" in Russian).
        <View className="mt-4 flex-row items-baseline">
          <Text className={`${subtextColor} mr-2`}>{t('serviceDetail.startingFrom')}</Text>
          <Text className={`text-3xl font-bold ${linkText}`}>{money(effective)}</Text>
          <Text className={`${subtextColor} ml-1`}>{priceSuffix(t, svc)}</Text>
          {hasDiscount ? (
            <Text className={`${subtextColor} ml-2 line-through`}>{money(base)}</Text>
          ) : null}
        </View>
      )}
    </>
  );

  // Everything after the photo and the title, in reading order. On the web design the accepted
  // pets and the facts sit in the summary beside the photo instead (`inSummary`).
  const sections = (
    <>
      {/* Where: first, for a place the pet goes to (see `place` above). */}
      {locationRole === 'place' && place
        ? section(
            t('shared.location'),
            <LocationCard
              places={[place]}
              title={svc.name ?? undefined}
              note={
                svc.details?.venue === Venue.Either ? t('serviceDetail.atYourPlaceOrTheirs') : null
              }
              distanceKm={service?.distanceFromMyLocationKm ?? svc.distanceFromMyLocationKm}
            />
          )
        : null}

      {/* About */}
      {(svc.description || svc.about) &&
        section(
          t('serviceDetail.about'),
          <Text className={`${subtextColor} leading-6`}>{svc.description ?? svc.about}</Text>
        )}

      {/* Provider */}
      {provider?.name &&
        section(
          t('serviceDetail.provider'),
          // Opens the provider's page (all their services and reviews). The card used to be
          // the only place a customer saw who they were booking, and it went nowhere.
          <TouchableOpacity
            {...(linkTo(navigation, 'ProviderDetail', {
              providerId: provider.id ?? svc.serviceProviderId,
            }) as object)}
            accessibilityRole="link"
            accessibilityLabel={provider.name}
            activeOpacity={0.8}
            disabled={!(provider.id ?? svc.serviceProviderId)}
            className="flex-row items-center">
            {providerAvatar ? (
              <Image
                source={{ uri: providerAvatar }}
                className="mr-3 h-12 w-12 rounded-full"
                resizeMode="cover"
              />
            ) : (
              <View className="mr-3 h-12 w-12 items-center justify-center rounded-full bg-brand-100">
                <Ionicons name="business-outline" size={22} color={BRAND_GREEN} />
              </View>
            )}
            <View className="flex-1">
              <Text className={`font-semibold ${textColor}`}>{provider.name}</Text>
              {basedAround ? (
                <View className="mt-0.5 flex-row items-center">
                  <Ionicons name="location-outline" size={14} color="#6B7280" />
                  <Text className={`${subtextColor} ml-1 flex-1 text-sm`}>{basedAround}</Text>
                </View>
              ) : null}
              {provider.yearsOfExperience != null ? (
                <Text className={`${subtextColor} mt-0.5 text-sm`}>
                  {tPlural(provider.yearsOfExperience, YEARS_OF_EXPERIENCE)}
                </Text>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      {/* The partner in their own words, from their application. */}
      {provider?.about ? (
        <Text className={`${subtextColor} -mt-2 mb-4 leading-6 ${gutter.px}`}>
          {provider.about}
        </Text>
      ) : null}

      {/* Pricing options (duration/price variants) — the booker picks one
              on the Book Service screen */}
      {hasOptions &&
        section(
          t('serviceDetail.pricingOptions'),
          pricingOptions.map((option, idx) => {
            const optionEffective = effectiveOptionPrice(svc, option);
            return (
              <View
                key={option.id ?? idx}
                className={`mb-2 flex-row items-center justify-between rounded-2xl p-3 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`}>
                <View className="mr-3 flex-1 flex-row items-center">
                  <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brand-100">
                    <Ionicons name="time-outline" size={20} color={BRAND_GREEN} />
                  </View>
                  <View className="flex-1">
                    <Text className={`font-medium ${textColor}`}>
                      {durationDisplayLabel(t, option.name)}
                    </Text>
                    <Text className={`text-xs ${subtextColor} mt-0.5`}>
                      {t('durations.nMin', { n: option.durationMinutes })}
                      {option.description ? ` • ${option.description}` : ''}
                    </Text>
                  </View>
                </View>
                <View className="items-end">
                  {optionEffective < option.price && (
                    <Text className={`text-xs ${subtextColor} line-through`}>
                      {money(option.price)}
                    </Text>
                  )}
                  <Text className={`font-semibold ${linkText}`}>{money(optionEffective)}</Text>
                </View>
              </View>
            );
          })
        )}

      {/* Additional services (add-ons) */}
      {addons.length > 0 &&
        section(
          t('serviceDetail.additionalServices'),
          addons.map((addon) => (
            <View
              key={addon.id ?? addon.kind}
              className={`mb-2 flex-row items-center justify-between rounded-2xl p-3 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`}>
              <View className="mr-3 flex-1 flex-row items-center">
                <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brand-100">
                  {/* Extras are provider-named now, so the icon comes from HOW it bills
                          rather than from a known name: a trip vs a flat service. */}
                  <Ionicons
                    name={isPerDistance(addon) ? 'car-outline' : 'heart-outline'}
                    size={20}
                    color={BRAND_GREEN}
                  />
                </View>
                <View className="flex-1">
                  {/* The kind in the reader's language; the description is the partner's own. */}
                  <Text className={`font-medium ${textColor}`}>{addonLabel(tEnum, addon)}</Text>
                  {addon.description ? (
                    <Text className={`text-xs ${subtextColor} mt-0.5`}>{addon.description}</Text>
                  ) : null}
                </View>
              </View>
              <Text className={`font-semibold ${linkText}`}>
                {addonPriceLabel(t, addon, serviceCurrency(svc))
                  ? `+${addonPriceLabel(t, addon, serviceCurrency(svc))}`
                  : t('addons.included')}
              </Text>
            </View>
          ))
        )}

      {/* Accepted pets */}
      {!isWebLayout && section(t('serviceDetail.acceptedPets'), speciesContent)}

      {/* Extra facts */}
      {!isWebLayout && facts.length > 0 && section(t('serviceDetail.goodToKnow'), factsContent)}

      {/* Working hours */}
      {openDays.length > 0 &&
        section(
          t('serviceDetail.workingHours'),
          openDays.map(([day, h]) => (
            <View key={day} className="flex-row items-center justify-between py-1.5">
              <Text className={`${textColor}`}>{t(`days.${day.toLowerCase()}` as any)}</Text>
              <Text className={subtextColor}>
                {/* A full-day window renders as a phrase, not "00:00 – 24:00" — which reads
                        like a data glitch rather than "we're open all day". */}
                {isAllDay(h.startTime, h.endTime)
                  ? t('serviceDetail.openAllDay')
                  : isOvernightHours(h.startTime, h.endTime)
                    ? `${h.startTime} – ${h.endTime} (${t('addEditService.nextDay')})`
                    : `${h.startTime} – ${h.endTime}`}
              </Text>
            </View>
          ))
        )}

      {/* Reviews: the partner's, as the stars are (finding 37), each naming its service. */}
      {svc.id ? (
        <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
          <ServiceReviews
            serviceId={svc.id}
            serviceProviderId={svc.serviceProviderId}
            rating={svc.rating}
            preview={5}
          />
        </View>
      ) : null}
    </>
  );

  // The photo beside the summary once the card has room for both (a 1440px window gives it
  // ~780px); a narrower card stacks them.
  const sideBySide = (cardWidth ?? 0) >= 640;
  const summaryLabel = (text: string) => (
    <Text className={`mb-2 mt-5 text-sm font-semibold ${textColor}`}>{text}</Text>
  );
  const details = isWebLayout ? (
    <>
      <View
        className={`p-6 ${sideBySide ? 'flex-row items-start' : ''}`}
        style={sideBySide ? { gap: 28 } : undefined}>
        <View style={sideBySide ? { width: '48%' } : { marginBottom: 20 }}>{webGallery}</View>
        <View style={{ flex: sideBySide ? 1 : undefined, minWidth: 0 }}>
          {titleBlock}
          {address ? (
            <View className="mt-3 flex-row items-center">
              <Ionicons name="location-outline" size={16} color="#6B7280" />
              <Text className={`${subtextColor} ml-1 flex-1 text-sm`}>{address}</Text>
            </View>
          ) : null}
          {summaryLabel(t('serviceDetail.acceptedPets'))}
          {speciesContent}
          {facts.length > 0 ? (
            <>
              {summaryLabel(t('serviceDetail.goodToKnow'))}
              {factsContent}
            </>
          ) : null}
        </View>
      </View>
      {sections}
    </>
  ) : (
    <>
      {phoneGallery}
      <View className={`${gutter.px} py-5`}>
        {titleBlock}
        {address ? (
          <View className="mt-3 flex-row items-center">
            <Ionicons name="location-outline" size={16} color="#6B7280" />
            <Text className={`${subtextColor} ml-1 flex-1 text-sm`}>{address}</Text>
          </View>
        ) : null}
      </View>
      {unavailable ? unavailableBox(`mb-4 ${gutter.mx}`) : null}
      {sections}
    </>
  );

  const unavailableNote = unavailableBox('mt-4');

  const bookingPanel = (
    <View className={`${cardBg} rounded-2xl border ${borderColor} p-5`}>
      <Text className={`${subtextColor} mb-1 text-sm`}>{t('serviceDetail.startingFrom')}</Text>
      <View className="flex-row flex-wrap items-baseline">
        <Text className={`text-3xl font-bold ${linkText}`}>{money(effective)}</Text>
        <Text className={`${subtextColor} ml-1`}>{priceSuffix(t, svc)}</Text>
        {hasDiscount ? (
          <Text className={`${subtextColor} ml-2 line-through`}>{money(base)}</Text>
        ) : null}
      </View>
      {unavailable ? unavailableNote : null}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ disabled: isLoading || unavailable }}
        aria-disabled={isLoading || unavailable}
        onPress={onBook}
        disabled={isLoading || unavailable}
        className={`mt-5 items-center rounded-2xl py-4 ${isLoading || unavailable ? 'bg-gray-300' : 'bg-brand-500'}`}>
        <Text className="text-lg font-bold text-brand-900">
          {unavailable ? t('serviceDetail.unavailableCta') : t('serviceDetail.bookNow')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={onMessage}
        disabled={isLoading}
        activeOpacity={0.8}
        className={`mt-3 flex-row items-center justify-center rounded-2xl border py-3 ${borderColor}`}>
        <Ionicons name="chatbubble-outline" size={18} color={BRAND_GREEN} />
        <Text className={`ml-2 font-semibold ${linkText}`}>{t('messages.messageProvider')}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      webFixed
      contentBg={contentBg}
      headerTitle={isWebLayout ? t('serviceDetail.title') : undefined}
      headerSubtitle={isWebLayout ? t('serviceDetail.subtitle') : undefined}
      headerChildren={
        isWebLayout ? undefined : (
          // mb-6 clears the rounded content sheet pulled 32px up over the header.
          <View className="mb-6 flex-1">
            <Text className={`text-xl font-bold ${onHeaderText}`}>{t('serviceDetail.title')}</Text>
            <Text className={`${isDarkMode ? 'text-gray-300' : 'text-brand-900'} text-sm`}>
              {t('serviceDetail.subtitle')}
            </Text>
          </View>
        )
      }>
      {isLoading ? (
        <View className="flex-1 items-center justify-center py-20">
          <ActivityIndicator size="large" color={BRAND_GREEN} />
        </View>
      ) : isWebLayout ? (
        // Only the details move on the web design: the page title and the booking card stay where
        // they are, so the price and Book Now are always beside whatever is being read (`webFixed`
        // stops the page itself from scrolling). The scroll pane spans the whole width under the
        // title, so its scrollbar sits on the window edge and the wheel works anywhere on the page,
        // and the booking card is sticky at its top. The pane used to be the details column alone,
        // which put the scrollbar in the middle of the page, between the details and the card.
        <View
          style={{ flex: 1, minHeight: 0, overflowY: 'auto' } as unknown as ViewStyle}
          {...({ dataSet: { detailsScroll: 'true' } } as any)}>
          <View className={`${gutter.px} flex-row items-start`} style={{ paddingBottom: 24 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View
                onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}
                className={`${cardBg} overflow-hidden rounded-2xl border ${borderColor}`}>
                {details}
              </View>
            </View>
            {/* `position: sticky` is web-only CSS; react-native-web passes it straight through. */}
            <View
              style={
                { width: 360, marginLeft: 32, position: 'sticky', top: 0 } as unknown as ViewStyle
              }>
              {bookingPanel}
            </View>
          </View>
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 110 }}>
          {details}
        </ScrollView>
      )}

      {/* Sticky footer: ask a question, or book. The chat button sits alongside Book Now
          because the question that stops someone booking ("do you take reactive dogs?")
          occurs to them right here, before any booking exists to hang a thread off. */}
      {!isWebLayout && (
        <StickyFooter
          className={`flex-row items-center ${cardBg} border-t ${borderColor} ${gutter.px} py-4`}>
          <TouchableOpacity
            onPress={onMessage}
            disabled={isLoading}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={t('messages.messageProvider')}
            className={`mr-3 h-14 w-14 items-center justify-center rounded-2xl border ${borderColor} ${
              isLoading ? 'opacity-50' : ''
            }`}>
            <Ionicons name="chatbubble-outline" size={22} color={BRAND_GREEN} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: isLoading || unavailable }}
            onPress={onBook}
            disabled={isLoading || unavailable}
            className={`flex-1 items-center rounded-2xl py-4 ${isLoading || unavailable ? 'bg-gray-300' : 'bg-brand-500'}`}
            style={
              isLoading || unavailable
                ? {}
                : {
                    shadowColor: BRAND_GREEN,
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.3,
                    shadowRadius: 8,
                    elevation: 8,
                  }
            }>
            <Text className="text-lg font-bold text-brand-900">
              {unavailable ? t('serviceDetail.unavailableCta') : t('serviceDetail.bookNow')}
            </Text>
          </TouchableOpacity>
        </StickyFooter>
      )}
      {/* What waits in the booking cart; above the phone's Book Now bar. */}
      <BookingCartPill bottomOffset={88} />
    </ScreenLayout>
  );
}
