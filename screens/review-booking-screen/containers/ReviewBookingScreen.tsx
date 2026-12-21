import { quoteTotal } from '../../../services/booking-quote';
import { requoteStep } from '../requote';
import { paymentChoice, wayFor, type PayWay } from '../paymentPlan';
import { checkoutLinks, earlierAppointments } from '../checkoutLinks';
import LinkChoice from '../components/LinkChoice';
import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  type ViewStyle,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import { addonLabel } from '../../../services/service-addons';
import { formatFullDate } from '../../../i18n/dates';
import { durationDisplayLabel } from '../../my-services-screen/serviceModel';
import { getErrorMessage } from '../../../services/http';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import PageHeader from '../../../components/shared/PageHeader';
import StickyFooter from '../../../components/shared/StickyFooter';
import { TOPBAR_HEIGHT } from '../../../components/layout/topBarMetrics';
import { useResponsive } from '../../../hooks/useResponsive';
import { PriceBreakdown, PaymentMethodSelector, AddonLine } from '../components';
import type { Appointment, CheckoutSection } from '../../book-service-screen/appointment';
import { useBookingCart } from '../../../context/BookingCartContext';
import { resolveImageUrl } from '../../../services/service-providers';
import { addressWithDetails } from '../../../services/geocoding';
import {
  ServiceDto,
  serviceCurrency,
  serviceAsksDeposit,
  serviceDeposit,
} from '../../../services/services';
import { DiscountType } from '../../../services/service-discounts';
import { createBookings, parseBookingDate, PaymentType } from '../../../services/bookings';
import { formatMoney } from '../../../services/currency';
import { showAlert } from '../../../services/alert';
import { ensurePaymentMethodId } from '../../../services/payment-methods';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useAppNavigation } from '../../../hooks/useAppNavigation';

type ReviewBookingRouteParams = {
  /** Every service in this checkout (the booking cart plus the form's own). */
  sections?: CheckoutSection[];
  /** One service, as older callers pass it. */
  service?: ServiceDto;
  appointments?: Appointment[];
};

// Builds the discount breakdown label, stating the discount type. For a percent
// discount we derive the rate from the amounts so the line reads "Discount
// (20% off)"; a fixed discount reads "Discount (Fixed amount)". Takes the
// translate function so the label follows the active language.
function discountLabel(
  t: (key: any, params?: Record<string, string | number>) => string,
  type: number | null | undefined,
  baseTotal: number,
  discountTotal: number
): string {
  if (type === DiscountType.Percent && baseTotal > 0) {
    const pct = Math.round((discountTotal / baseTotal) * 100);
    return t('reviewBooking.discountPercent', { pct });
  }
  if (type === DiscountType.Fixed) return t('reviewBooking.discountFixed');
  return t('reviewBooking.discount');
}

/**
 * One service's share of the bill: the whole (pre-discount) service total, the discount on its own
 * line, the extras aggregated by name, and the total. `a.service.price` is the effective
 * (already-discounted) per-appointment price; each appointment's whole price is its chosen pricing
 * option's base price when one was picked (appointments may mix options), else the service's
 * pricing.basePrice, so base − discount == effective == the booked total.
 */
function priceSection(
  t: (key: any, params?: Record<string, string | number>) => string,
  { service, appointments }: CheckoutSection
) {
  const effectiveServiceTotal = appointments.reduce((s, a) => s + a.service.price, 0);
  const baseUnit = service.pricing?.basePrice ?? 0;
  const serviceTotal = appointments.reduce(
    (s, a) => s + (a.pricingOptionBase ?? (baseUnit > 0 ? baseUnit : a.service.price)),
    0
  );
  const discountTotal = Math.max(0, serviceTotal - effectiveServiceTotal);
  const discount =
    discountTotal > 0
      ? {
          label: discountLabel(t, service.appliedDiscountType, serviceTotal, discountTotal),
          amount: discountTotal,
        }
      : null;
  // Aggregate add-ons by name across all appointments so each one is its own
  // breakdown line. For per-km location add-ons the distance-pricing components
  // (start fee / per-km charge / free-km credit) are summed too, so the line can
  // show an itemized sub-breakdown that reconciles to the add-on total.
  const addonLines: AddonLine[] = Object.values(
    appointments
      .flatMap((a) => a.addons)
      .reduce<Record<number, AddonLine>>((acc, ad) => {
        const cur = acc[ad.kind] ?? { kind: ad.kind, price: 0 };
        cur.price += ad.price;
        // A per-distance line reports the fees and the leg's distance behind its amount. The
        // per-km portion is derived as price − baseFee so the sub-lines always reconcile to what
        // is charged, rather than re-deriving the surcharge formula here.
        if (ad.baseFee != null && ad.perKmFee != null) {
          const agg = cur.breakdown ?? {
            baseFee: 0,
            perKmFee: ad.perKmFee,
            distanceKm: 0,
            distanceCharge: 0,
            count: 0,
          };
          agg.baseFee += ad.baseFee;
          agg.perKmFee = ad.perKmFee;
          agg.distanceKm += ad.distanceKm ?? 0;
          agg.distanceCharge += Math.max(0, ad.price - ad.baseFee);
          agg.count += 1;
          cur.breakdown = agg;
        }
        acc[ad.kind] = cur;
        return acc;
      }, {})
  );
  const total = appointments.reduce((s, a) => s + a.total, 0);
  return { serviceTotal, discount, addonLines, total };
}

export default function ReviewBookingScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const { resetToScreen } = useAppNavigation();
  const route = useRoute<RouteProp<{ params: ReviewBookingRouteParams }, 'params'>>();
  const params = route.params;
  // A checkout of one service or several (feedback 2026-10-21): the sections the form sends, or
  // the single service older callers pass.
  const sections: CheckoutSection[] =
    params.sections ??
    (params.service ? [{ service: params.service, appointments: params.appointments ?? [] }] : []);
  const cart = useBookingCart();
  const { currentUser } = useAuth();
  const { showError } = useToast();
  const { t, tEnum } = useLocale();
  const imageOf = (service: ServiceDto) =>
    resolveImageUrl(
      service.imageUrl ?? (service.photos?.find((p) => p.isSelected) ?? service.photos?.[0])?.src
    );
  const {
    isDarkMode,
    cardBg,
    bgColor: contentBg,
    textColor,
    subtextColor,
    borderColor,
    linkText,
  } = useThemeColors();
  // Each booking pays its own service's way; the choice applies to the services that take both
  // (paymentPlan.ts; the owner's decision, 2026-12-21).
  const choice = paymentChoice(sections.map((sec) => sec.service));
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PayWay>(
    choice.card || !choice.cash ? 'online' : 'cash'
  );
  const wayOf = (sec: CheckoutSection) => wayFor(sec.service, selectedPaymentMethod);
  // What the customer is signing up to: a cash booking is settled in person; a card booking with
  // a deposit can't start until it is paid, and cancelling after paying it keeps it (G3, G5).
  const anyCard = sections.some((sec) => wayOf(sec) === 'online');
  const anyCash = sections.some((sec) => wayOf(sec) === 'cash');
  const asksDeposit = sections.some(
    (sec) => wayOf(sec) === 'online' && serviceAsksDeposit(sec.service)
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Services that go ahead only with earlier appointments, by section (checkoutLinks.ts, 2026-12-21).
  const [tiedTo, setTiedTo] = useState<Record<number, string[]>>({});
  const toggleTie = (section: number, key: string) =>
    setTiedTo((cur) => {
      const now = cur[section] ?? [];
      return {
        ...cur,
        [section]: now.includes(key) ? now.filter((k) => k !== key) : [...now, key],
      };
    });
  // "Pet taxi · Mon, Dec 28 · 09:00": an earlier appointment as the choice names it.
  const appointmentLabel = (key: string) => {
    const [s, a] = key.split(':').map(Number);
    const apt = sections[s]?.appointments[a];
    if (!apt) return key;
    const start = parseBookingDate(apt.bookingFrom);
    const time = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
    return `${sections[s].service.name ?? t('reviewBooking.yourService')} · ${formatFullDate(start)} · ${time}`;
  };
  // The total the server quoted at Confirm when it differed from the one shown; the next Confirm
  // books at it (requote.ts).
  const [repricedTotal, setRepricedTotal] = useState<number | null>(null);

  const priced = sections.map((section) => ({ section, ...priceSection(t, section) }));
  const grandTotal = priced.reduce((sum, p) => sum + p.total, 0);
  const appointmentCount = sections.reduce((n, sec) => n + sec.appointments.length, 0);
  // What the deposits come to: each appointment is its own booking with its own deposit. The
  // screen said a deposit would be needed and never how much.
  const depositTotal = sections.reduce(
    (sum, sec) =>
      wayOf(sec) === 'cash'
        ? sum
        : sum + sec.appointments.reduce((s, a) => s + serviceDeposit(sec.service, a.total), 0),
    0
  );

  const handleConfirm = async () => {
    if (!currentUser?.id) {
      showAlert(t('reviewBooking.notSignedInTitle'), t('reviewBooking.notSignedInMsg'));
      return;
    }
    setIsSubmitting(true);
    try {
      // One payment method row per way the checkout uses.
      const methodFor: Record<PayWay, number> = {
        online: anyCard ? await ensurePaymentMethodId(currentUser.id, PaymentType.Card) : 0,
        cash: anyCash ? await ensurePaymentMethodId(currentUser.id, PaymentType.Cash) : 0,
      };

      const inputs = sections.flatMap((section) => {
        const { service, appointments } = section;
        const isCash = wayOf(section) === 'cash';
        const paymentMethodId = methodFor[wayOf(section)];
        return appointments.map((apt) => ({
          userId: currentUser.id,
          serviceProviderId: service.serviceProviderId,
          serviceId: apt.service.id,
          petId: apt.pet.id,
          paymentMethodId,
          bookingFrom: apt.bookingFrom,
          // For option bookings the server derives bookingTo/basePrice from the
          // option — the values below are sent but ignored in that case.
          bookingTo: apt.bookingTo,
          basePrice: apt.service.price,
          discountAmount: 0,
          totalPrice: apt.total,
          pricingOptionId: apt.pricingOptionId,
          paymentType: isCash ? PaymentType.Cash : PaymentType.Card,
          pickupAddress: apt.pickupAddress,
          leaveOverAddress: apt.leaveOverAddress,
          venueAddress: apt.venueAddress,
          // Ids only — the server re-resolves each extra's price from the service's catalog and
          // re-measures each trip leg from the addresses above. No distance is sent: a
          // client-supplied one would override the measurement that sets the price.
          additionalServiceIds: apt.addonIds,
          note: apt.note,
        }));
      });

      // Priced again now: the shown total came from the form's quote, and the server books at its
      // own price at this moment. A different total is shown and needs another Confirm.
      const step = requoteStep(grandTotal, await quoteTotal(inputs), repricedTotal);
      if (step.kind === 'changed') {
        setRepricedTotal(step.total);
        showAlert(
          t('reviewBooking.priceChangedTitle'),
          t('reviewBooking.priceChangedMsg', {
            total: formatMoney(step.total, serviceCurrency(sections[0].service)),
          })
        );
        return;
      }

      // Every appointment in one all-or-nothing call: if any is refused (a slot taken meanwhile, a
      // lead time missed) none is kept. They used to be created one by one, so a failure on the
      // second left the first booked while this screen said "booking failed", and retrying
      // booked the first one again.
      await createBookings(inputs, checkoutLinks(sections, tiedTo));

      // Booked: what was waiting in the cart is done with.
      cart.clear();
      // The confirmation replaces the checkout: pushed on top, Back from it returned to the form
      // and this review, ready to book the same thing again (review 2026-12-16, T23).
      resetToScreen('BookingConfirmed', {
        serviceName:
          sections.length === 1
            ? (sections[0].service.name ?? t('reviewBooking.yourService'))
            : t('reviewBooking.nServices', { count: sections.length }),
      });
    } catch (error) {
      showError(getErrorMessage(error, t('reviewBooking.bookingFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const { isWebLayout } = useResponsive();

  // One breakdown per service, each with its own total; several add up to a grand total.
  const many = priced.length > 1;
  const priceBreakdown = (
    <View>
      {priced.map(({ section, serviceTotal, discount, addonLines, total }) => (
        <PriceBreakdown
          key={section.service.id}
          title={many ? (section.service.name ?? undefined) : undefined}
          totalLabel={many ? t('reviewBooking.subtotal') : undefined}
          isDarkMode={isDarkMode}
          textColor={textColor}
          subtextColor={subtextColor}
          borderColor={borderColor}
          serviceTotal={serviceTotal}
          discount={discount}
          addons={addonLines}
          total={total}
          currency={serviceCurrency(section.service)}
        />
      ))}
      {many ? (
        <View className={`border-t ${gutter.px} flex-row justify-between py-4 ${borderColor}`}>
          <Text className={`text-base font-bold ${textColor}`}>
            {t('reviewBooking.grandTotal', { count: appointmentCount })}
          </Text>
          <Text className={`text-2xl font-bold ${linkText}`}>
            {formatMoney(grandTotal, serviceCurrency(sections[0].service))}
          </Text>
        </View>
      ) : null}
      {repricedTotal != null ? (
        <View className={`border-t ${gutter.px} py-4 ${borderColor}`}>
          <Text accessibilityLiveRegion="polite" className="text-sm font-semibold text-amber-700">
            {t('reviewBooking.priceNow', {
              total: formatMoney(repricedTotal, serviceCurrency(sections[0].service)),
            })}
          </Text>
        </View>
      ) : null}
      {/* When the money moves: the deposit once the provider confirms, the rest afterwards. */}
      {depositTotal > 0 ? (
        <View className={`border-t ${gutter.px} py-4 ${borderColor}`}>
          <View className="mb-2 flex-row justify-between">
            <Text className={`mr-3 flex-1 text-sm ${subtextColor}`}>
              {t('reviewBooking.depositDue')}
            </Text>
            <Text className={`text-sm font-semibold ${textColor}`}>
              {formatMoney(depositTotal, serviceCurrency(sections[0].service))}
            </Text>
          </View>
          <View className="flex-row justify-between">
            <Text className={`mr-3 flex-1 text-sm ${subtextColor}`}>
              {t('reviewBooking.restAfter')}
            </Text>
            <Text className={`text-sm font-semibold ${textColor}`}>
              {formatMoney(
                Math.max(0, grandTotal - depositTotal),
                serviceCurrency(sections[0].service)
              )}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  const confirmButton = (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={isSubmitting}
      onPress={handleConfirm}
      className="items-center rounded-2xl bg-brand-500 py-4"
      style={{ opacity: isSubmitting ? 0.7 : 1 }}>
      {isSubmitting ? (
        <ActivityIndicator color="white" />
      ) : (
        <Text className="text-lg font-bold text-white">{t('reviewBooking.confirmBooking')}</Text>
      )}
    </TouchableOpacity>
  );

  // The booking itself: what, when, for which pet, where, and how it is paid. The phone
  // scrolls it above a pinned Confirm bar; the web design sets it beside the price card.
  const details = (
    <>
      {sections.map((section, sectionIndex) => {
        const service = section.service;
        const image = imageOf(service);
        return (
          <View
            key={service.id ?? sectionIndex}
            className={sectionIndex > 0 ? `border-t ${borderColor}` : ''}>
            {/* Service Info */}
            <View className={`flex-row items-center ${gutter.px} py-5`}>
              {image ? (
                <Image
                  source={{ uri: image }}
                  className="mr-4 h-16 w-16 rounded-xl"
                  resizeMode="cover"
                />
              ) : (
                <View
                  className={`mr-4 h-16 w-16 rounded-xl ${isDarkMode ? 'bg-gray-800' : 'bg-gray-200'} items-center justify-center`}>
                  <Ionicons name="paw" size={26} color="#9CA3AF" />
                </View>
              )}
              <View className="flex-1">
                <Text className={`text-lg font-bold ${textColor}`}>
                  {service.name ?? 'Service'}
                </Text>
                {service.basicServiceName ? (
                  <Text className={`mt-1 text-sm ${linkText}`}>{service.basicServiceName}</Text>
                ) : null}
              </View>
            </View>

            {/* Booking Details — one block per appointment */}
            <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
              <Text className={`text-base font-semibold ${textColor} mb-4`}>
                {t('reviewBooking.bookingDetails')}
                {section.appointments.length > 1 ? ` (${section.appointments.length})` : ''}
              </Text>
              {section.appointments.map((apt, i) => {
                const start = parseBookingDate(apt.bookingFrom);
                const clock = (d: Date) =>
                  d.toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  });
                return (
                  <View key={apt.id} className={i > 0 ? `mt-4 border-t pt-4 ${borderColor}` : ''}>
                    <Text className={`text-base font-semibold ${textColor}`}>
                      {apt.service.name}{' '}
                      <Text className={`${subtextColor} font-normal`}>
                        {t('bookService.forPet', { name: apt.pet.name })}
                      </Text>
                    </Text>
                    <View className="mt-1.5 flex-row items-center">
                      <Ionicons
                        name="calendar-outline"
                        size={14}
                        color={BRAND_GREEN}
                        style={{ marginRight: 6 }}
                      />
                      <Text className={`text-sm ${subtextColor}`}>{formatFullDate(start)}</Text>
                    </View>
                    <View className="mt-1 flex-row items-center">
                      <Ionicons
                        name="time-outline"
                        size={14}
                        color={BRAND_GREEN}
                        style={{ marginRight: 6 }}
                      />
                      <Text className={`text-sm ${subtextColor}`}>
                        {/* The window, not just its start: "10:00 – 11:00", as Booking Details reads. */}
                        {`${clock(start)} – ${clock(parseBookingDate(apt.bookingTo))}`}
                      </Text>
                    </View>
                    {apt.pricingOptionName && (
                      <View className="mt-1 flex-row items-center">
                        <Ionicons
                          name="pricetag-outline"
                          size={14}
                          color={BRAND_GREEN}
                          style={{ marginRight: 6 }}
                        />
                        <Text className={`text-sm ${subtextColor}`}>
                          {t('bookService.option', {
                            name: durationDisplayLabel(t, apt.pricingOptionName),
                          })}
                        </Text>
                      </View>
                    )}
                    {apt.addons.length > 0 && (
                      <Text className={`text-xs ${subtextColor} mt-1`}>
                        + {apt.addons.map((a) => addonLabel(tEnum, a)).join(', ')}
                      </Text>
                    )}
                    {apt.pickupAddress ? (
                      <View className="mt-1 flex-row items-start">
                        <Ionicons
                          name="car-outline"
                          size={14}
                          color={BRAND_GREEN}
                          style={{ marginRight: 6, marginTop: 1 }}
                        />
                        <Text className={`text-xs ${subtextColor} flex-1`}>
                          {t('reviewBooking.pickupLine', {
                            address: addressWithDetails(apt.pickupAddress, t),
                          })}
                        </Text>
                      </View>
                    ) : null}
                    {apt.leaveOverAddress ? (
                      <View className="mt-1 flex-row items-start">
                        <Ionicons
                          name="home-outline"
                          size={14}
                          color={BRAND_GREEN}
                          style={{ marginRight: 6, marginTop: 1 }}
                        />
                        <Text className={`text-xs ${subtextColor} flex-1`}>
                          {t('reviewBooking.dropoffLine', {
                            address: addressWithDetails(apt.leaveOverAddress, t),
                          })}
                        </Text>
                      </View>
                    ) : null}
                    {apt.note ? (
                      <View className="mt-1 flex-row items-start">
                        <Ionicons
                          name="chatbox-ellipses-outline"
                          size={14}
                          color={BRAND_GREEN}
                          style={{ marginRight: 6, marginTop: 1 }}
                        />
                        <Text className={`text-xs ${subtextColor} flex-1`}>
                          {t('reviewBooking.noteLine', { note: apt.note })}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {sectionIndex > 0 ? (
                <LinkChoice
                  options={earlierAppointments(sections, sectionIndex).map((key) => ({
                    key,
                    label: appointmentLabel(key),
                  }))}
                  selected={tiedTo[sectionIndex] ?? []}
                  onToggle={(key) => toggleTie(sectionIndex, key)}
                />
              ) : null}
            </View>
          </View>
        );
      })}

      {!isWebLayout && priceBreakdown}

      <PaymentMethodSelector
        isDarkMode={isDarkMode}
        textColor={textColor}
        subtextColor={subtextColor}
        borderColor={borderColor}
        selectedMethod={selectedPaymentMethod}
        onSelectMethod={(way) => setSelectedPaymentMethod(way as PayWay)}
        allowCard={choice.card}
        allowCash={choice.cash}
        fixed={choice.fixed}
      />
      {/* Choosing "online" charges nothing here; the pay sheet is on the booking, once the
        provider has confirmed. Without this the next screen's "sent to the provider" read
        as if a payment had gone missing. */}
      <Text className={`${gutter.px} -mt-2 pb-4 text-xs ${subtextColor}`}>
        {[
          anyCard ? t('reviewBooking.payLaterNote') : '',
          anyCash ? t('reviewBooking.cashNote') : '',
        ]
          .filter(Boolean)
          .join(' ')}
        {asksDeposit ? ` ${t('reviewBooking.depositNote')}` : ''}
      </Text>

      {/* Cancellation Policy */}
      <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
        <Text className={`text-base font-semibold ${textColor} mb-3`}>
          {t('reviewBooking.cancellationPolicy')}
        </Text>
        <Text className={`text-sm ${subtextColor} leading-6`}>
          {asksDeposit
            ? t('reviewBooking.cancellationPolicyDeposit')
            : t('reviewBooking.cancellationPolicyText')}
        </Text>
        <TouchableOpacity
          accessibilityRole="link"
          onPress={() => (navigation as any).navigate('Legal', { doc: 'terms' })}
          className="mt-2 self-start">
          <Text className={`text-sm font-semibold ${linkText}`}>{t('legal.fullTerms')}</Text>
        </TouchableOpacity>
      </View>

      {/* What happens after Confirm. "Request sent" used to be the last thing the checkout
        said, and nothing told the customer that the provider still has to accept, when they
        pay, or where to talk to them. */}
      <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
        <Text className={`text-base font-semibold ${textColor} mb-3`}>
          {t('reviewBooking.nextStepsTitle')}
        </Text>
        {[
          t('reviewBooking.nextStep1'),
          ...(anyCard ? [t('reviewBooking.nextStep2Card')] : []),
          ...(anyCash ? [t('reviewBooking.nextStep2Cash')] : []),
          t('reviewBooking.nextStep3'),
        ].map((step, i) => (
          <View key={i} className="mb-3 flex-row items-start">
            <View className="mr-3 h-6 w-6 items-center justify-center rounded-full bg-brand-500">
              <Text className="text-xs font-bold text-white">{i + 1}</Text>
            </View>
            <Text className={`flex-1 text-sm leading-5 ${subtextColor}`}>{step}</Text>
          </View>
        ))}
      </View>
    </>
  );

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      headerTitle={t('reviewBooking.title')}
      contentBg={contentBg}
      // The web design lays the page out itself (below), so the price card can sit level with the
      // title. Inert on the phone design.
      webBare>
      {isWebLayout ? (
        /*
          The checkout shape on a desktop: the price and Confirm beside the booking, staying in view
          while the user checks the dates and add-ons, which is what every checkout page does and
          what the phone's pinned bar is a small-screen substitute for.

          One scroll pane spans the width under the top bar, so its scrollbar is on the window edge
          and the wheel works anywhere on the page; the title and the details move in it, and the
          card is sticky at its top, level with the Back link. The whole page used to scroll, which
          took the card (and Confirm) away with the details, and the card began under the title,
          well down the window (feedback 2026-11-08).
        */
        <View
          style={{ flex: 1, minHeight: 0, overflowY: 'auto' } as unknown as ViewStyle}
          {...({ dataSet: { checkoutScroll: 'true' } } as any)}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            {/* The column pads its own rows; only the title needs the page gutter here. */}
            <View style={{ flex: 1, minWidth: 0, paddingBottom: 32 }}>
              <View className={gutter.px}>
                <PageHeader title={t('reviewBooking.title')} showBackButton />
              </View>
              {details}
            </View>

            <View
              // mr-8: the page gutter on the window side, as every page has (the column pads itself).
              className="mr-8"
              style={
                {
                  width: 360,
                  marginLeft: 24,
                  marginTop: 32,
                  // `position: sticky` is web-only CSS; react-native-web passes it straight through.
                  position: 'sticky',
                  top: 32,
                } as unknown as ViewStyle
              }>
              <View
                className={`${cardBg} border ${borderColor} rounded-2xl`}
                // Never taller than the window: a checkout of several services has a breakdown each,
                // and a sticky card longer than the window would hold Confirm below the fold until the
                // very end of the page. The breakdown scrolls instead; Confirm stays.
                style={
                  {
                    padding: 20,
                    maxHeight: `calc(100vh - ${TOPBAR_HEIGHT + 64}px)`,
                  } as unknown as ViewStyle
                }>
                <View
                  style={
                    { flexShrink: 1, minHeight: 0, overflowY: 'auto' } as unknown as ViewStyle
                  }>
                  {priceBreakdown}
                </View>
                <View className="mt-4">{confirmButton}</View>
              </View>
            </View>
          </View>
        </View>
      ) : (
        <>
          <View style={{ flex: 1 }}>
            <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 100 }}>
              {details}
            </ScrollView>
          </View>
          <StickyFooter className={`${cardBg} border-t ${borderColor} ${gutter.px} py-4`}>
            {confirmButton}
          </StickyFooter>
        </>
      )}
    </ScreenLayout>
  );
}
