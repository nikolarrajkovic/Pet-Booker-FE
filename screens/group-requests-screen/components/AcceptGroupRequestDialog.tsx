import { addWallMinutes, wallClockNow } from '../../../services/wall-clock';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import FormIssues from '../../../components/shared/FormIssues';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useLocale } from '../../../context/LocaleContext';
import { formatMoney } from '../../../services/currency';
import type { GroupBookingRequestDto } from '../../../services/group-booking-requests';
import { parseBookingDate } from '../../../services/bookings';
import { addonLabel, addonPriceLabel } from '../../../services/service-addons';
import { sortPricingOptions } from '../../../services/service-pricing-options';
import { formatRequestWhen } from '../groupRequestFormat';

type Props = {
  request: GroupBookingRequestDto | null;
  onClose: () => void;
  /** `startInMinutes` only for an ASAP request: how soon the provider can be there. */
  onConfirm: (
    serviceId: number,
    pricingOptionId: number | null,
    startInMinutes: number | null
  ) => void;
};

/** "I can be there in…" — the offers an ASAP request's accept takes (the server allows 0–180). */
const START_IN_CHOICES = [0, 15, 30, 45, 60, 90, 120, 180];

/**
 * "Accept with which service?" — the provider's own services that fit the request (the server
 * lists exactly the ones its accept gate will take), preselecting the one the owner picked them
 * from. A service that prices by duration needs one picked; the booking's end then follows it.
 * Accepting is first come, first served and creates a confirmed booking, so the dialog says so.
 */
export default function AcceptGroupRequestDialog({ request, onClose, onConfirm }: Props) {
  const { isDarkMode, cardBg, textColor, subtextColor, borderColor, linkText } = useThemeColors();
  const { t, tEnum } = useLocale();
  const services = request?.myEligibleServices ?? [];
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [optionId, setOptionId] = useState<number | null>(null);
  const [startIn, setStartIn] = useState<number | null>(null);
  // Accept was pressed before every choice was made: list what is left.
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const preselected = services.find((s) => s.isPreselected) ?? services[0];
    setServiceId(preselected?.serviceId ?? null);
    setOptionId(null);
    setStartIn(null);
    setTried(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);

  const chosen = services.find((s) => s.serviceId === serviceId);
  const needsOption = (chosen?.pricingOptions.length ?? 0) > 0;
  // The server starts it at the next whole minute plus the offer (AcceptedWindow) — say the same.
  const startAt = (minutes: number) => {
    const next = wallClockNow();
    if (next.getSeconds() > 0 || next.getMilliseconds() > 0) {
      next.setSeconds(0, 0);
      return addWallMinutes(next, minutes + 1);
    }
    return addWallMinutes(next, minutes);
  };
  // An ASAP request has no start yet: the provider says how soon they can be there, no later than
  // the owner's deadline (which is the request's own "open until").
  const asap = !!request?.isAsap && !!request.activeUntil;
  const deadline = asap ? parseBookingDate(request!.activeUntil!).getTime() : 0;
  const startChoices = asap ? START_IN_CHOICES.filter((m) => startAt(m).getTime() <= deadline) : [];
  const clock = (d: Date) =>
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
  const ready = chosen != null && (!needsOption || optionId != null) && (!asap || startIn != null);
  // Which choice Accept is still waiting for. It used to be greyed out and unpressable with no
  // reason given; now it stays grey but pressing it lists these, the dialog's own questions.
  const unanswered = [
    chosen == null ? t('groupRequest.withService') : null,
    chosen != null && needsOption && optionId == null
      ? t('bookService.chooseDuration').replace(/\s*\*$/, '')
      : null,
    asap && startIn == null ? t('groupRequest.startInTitle') : null,
  ].filter((q): q is string => !!q);

  const choice = (
    key: string,
    active: boolean,
    onPress: () => void,
    title: string,
    sub: string,
    price: string
  ) => (
    <TouchableOpacity
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      // react-native-web 0.21 reads aria-* (accessibilityState alone never reaches the DOM).
      aria-checked={active}
      onPress={onPress}
      className={`mb-2 flex-row items-center rounded-2xl border-2 p-3 ${
        active
          ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
          : `${borderColor} ${cardBg}`
      }`}>
      <Ionicons
        name={active ? 'radio-button-on' : 'radio-button-off'}
        size={20}
        color={BRAND_GREEN}
      />
      <View className="ml-3 flex-1">
        <Text className={`text-sm font-semibold ${textColor}`}>{title}</Text>
        {sub ? <Text className={`text-xs ${subtextColor}`}>{sub}</Text> : null}
      </View>
      <Text className={`ml-2 text-sm font-bold ${linkText}`}>{price}</Text>
    </TouchableOpacity>
  );

  return (
    <ResponsiveModal
      visible={request != null}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={520}>
      <View className={`${cardBg} p-5`}>
        <Text className={`mb-1 text-lg font-bold ${textColor}`}>
          {t('groupRequest.acceptTitle')}
        </Text>
        {request && (
          <Text className={`mb-4 text-sm ${subtextColor}`}>{formatRequestWhen(t, request)}</Text>
        )}
        <ScrollView style={{ maxHeight: 380 }}>
          {asap ? (
            <View className="mb-4">
              <Text className={`mb-2 text-sm font-semibold ${textColor}`}>
                {t('groupRequest.startInTitle')}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {startChoices.map((m) => {
                  const active = startIn === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      aria-checked={active}
                      onPress={() => setStartIn(m)}
                      className={`rounded-full border px-3 py-2 ${
                        active
                          ? `border-brand-500 ${isDarkMode ? 'bg-[#243447]' : 'bg-brand-50'}`
                          : `${borderColor} ${cardBg}`
                      }`}>
                      <Text
                        className={`text-sm ${active ? `font-semibold ${linkText}` : subtextColor}`}>
                        {m === 0
                          ? t('groupRequest.startNow')
                          : t('groupRequest.startInMin', { n: m })}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {startIn != null ? (
                <Text className={`mt-2 text-xs font-medium ${linkText}`}>
                  {t('groupRequest.startsAt', { time: clock(startAt(startIn)) })}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Text className={`mb-2 text-sm font-semibold ${textColor}`}>
            {t('groupRequest.withService')}
          </Text>
          {services.map((s) =>
            choice(
              `service-${s.serviceId}`,
              s.serviceId === serviceId,
              () => {
                setServiceId(s.serviceId);
                setOptionId(null);
              },
              s.name,
              s.isPreselected ? t('groupRequest.pickedByOwner') : '',
              formatMoney(s.price, s.currency)
            )
          )}
          {needsOption && (
            <>
              <Text className={`mb-2 mt-3 text-sm font-semibold ${textColor}`}>
                {t('bookService.chooseDuration')}
              </Text>
              {sortPricingOptions(chosen!.pricingOptions).map((o) =>
                choice(
                  `option-${o.id}`,
                  o.id === optionId,
                  () => setOptionId(o.id),
                  o.name,
                  t('durations.nMin', { n: o.durationMinutes }),
                  formatMoney(o.price, chosen!.currency)
                )
              )}
            </>
          )}
          {/* What the owner asked for goes on the bill too: say so, with its price, before the
              provider commits to it. */}
          {(chosen?.requiredExtras.length ?? 0) > 0 && (
            <>
              <Text className={`mb-1 mt-3 text-sm font-semibold ${textColor}`}>
                {t('groupRequest.requiredExtras')}
              </Text>
              {chosen!.requiredExtras.map((e) => (
                <View key={e.id ?? e.kind} className="flex-row items-center justify-between py-1">
                  <Text className={`text-sm ${textColor}`}>{addonLabel(tEnum, e)}</Text>
                  <Text className={`text-sm ${subtextColor}`}>
                    {addonPriceLabel(t, e, chosen!.currency) ?? t('addons.included')}
                  </Text>
                </View>
              ))}
            </>
          )}
        </ScrollView>
        <Text className={`mb-4 mt-3 text-xs ${subtextColor}`}>{t('groupRequest.acceptNote')}</Text>
        <FormIssues issues={tried ? unanswered : []} compact className="mb-3" />
        <View className="flex-row" style={{ gap: 12 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            className={`flex-1 items-center rounded-xl border py-3 ${borderColor}`}>
            <Text className={`font-semibold ${textColor}`}>{t('requests.cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            aria-disabled={!ready}
            onPress={() => {
              if (!ready || !chosen) {
                setTried(true);
                return;
              }
              onConfirm(chosen.serviceId, needsOption ? optionId : null, asap ? startIn : null);
            }}
            className={`flex-1 items-center rounded-xl py-3 ${ready ? 'bg-brand-500' : 'bg-gray-300'}`}>
            <Text className="font-semibold text-brand-900">{t('groupRequest.acceptConfirm')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
