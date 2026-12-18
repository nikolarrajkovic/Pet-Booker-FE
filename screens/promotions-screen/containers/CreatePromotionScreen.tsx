import { parseAmount } from '../../../services/amount';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useCurrency } from '../../../hooks/useCurrency';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import DatePicker from '../../../components/shared/DatePicker';
import { getServices, ServiceDto, serviceCurrency } from '../../../services/services';
import { formatMoney } from '../../../services/currency';
import { getErrorMessage } from '../../../services/http';
import { showAlert } from '../../../services/alert';
import {
  createServiceDiscount,
  DiscountType,
  endOfDayIso,
} from '../../../services/service-discounts';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { formatShortDate } from '../../../i18n/dates';

const fmtDate = (d: Date | null) => (d ? formatShortDate(d) : '');

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export default function CreatePromotionScreen() {
  const gutter = usePageGutter();
  const { leaveTo } = useAppNavigation();
  const { currentUser } = useAuth();
  const { isDarkMode, cardBg, textColor, subtextColor, borderColor, inputBg, linkText } =
    useThemeColors();
  const { showError } = useToast();
  const { t } = useLocale();

  const [services, setServices] = useState<ServiceDto[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(true);

  const [serviceId, setServiceId] = useState<number | null>(null);
  const [discountType, setDiscountType] = useState<number>(DiscountType.Percent);
  const [amount, setAmount] = useState('');
  const [startDate, setStartDate] = useState<Date>(startOfDay(new Date()));
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const providerId = currentUser?.serviceProviderId || null;
  const isPercent = discountType === DiscountType.Percent;
  // A fixed discount is money in the discounted service's currency; a percentage isn't money.
  const selectedServiceCurrency = serviceCurrency(services.find((s) => s.id === serviceId));
  const { prefix: currencyPrefix, suffix: currencySuffix } = useCurrency(selectedServiceCurrency);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!providerId) {
        setIsLoadingServices(false);
        return;
      }
      try {
        const list = await getServices({ serviceProviderId: providerId });
        if (!cancelled) setServices(list);
      } catch (e) {
        if (!cancelled) showError(getErrorMessage(e, t('promotions.servicesLoadFailed')));
      } finally {
        if (!cancelled) setIsLoadingServices(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [providerId, showError, t]);

  const amountNum = useMemo(() => parseAmount(amount) ?? NaN, [amount]);

  // Create stays pressable while the form is incomplete: each check below says what is missing.
  // It used to be greyed out until all of them passed, so none of these messages could ever show
  // and the button just did nothing.
  const handleCreate = async () => {
    if (serviceId == null) {
      showAlert(t('promotions.pickServiceTitle'), t('promotions.pickServiceMsg'));
      return;
    }
    if (isNaN(amountNum) || amountNum <= 0) {
      showAlert(t('promotions.enterAmountTitle'), t('promotions.enterAmountMsg'));
      return;
    }
    if (isPercent && amountNum > 100) {
      showAlert(t('promotions.invalidPctTitle'), t('promotions.invalidPctMsg'));
      return;
    }
    if (endDate && endDate < startDate) {
      showAlert(t('promotions.invalidDatesTitle'), t('promotions.invalidDatesMsg'));
      return;
    }

    setIsSubmitting(true);
    try {
      await createServiceDiscount({
        serviceId,
        type: discountType,
        amount: amountNum,
        percentAmount: isPercent ? amountNum : null,
        applyFrom: startDate.toISOString(),
        // The picked end DAY is included in the offer — see endOfDayIso.
        applyTo: endDate ? endOfDayIso(endDate) : null,
        isEnabled: true,
      });
      leaveTo('Promotions');
    } catch (e) {
      showError(getErrorMessage(e, t('promotions.createFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const contentBg = isDarkMode ? 'bg-[#0f1621]' : 'bg-[#F5F7FA]';
  const labelColor = isDarkMode ? 'text-gray-300' : 'text-gray-700';
  const dateField = `${inputBg} border ${borderColor} rounded-xl px-4 py-3.5 flex-row items-center justify-between`;

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      headerTitle={t('promotions.createTitle')}
      headerSubtitle={t('promotions.createSubtitle')}
      contentBg={contentBg}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 20,
          paddingBottom: 40,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <FormCard>
          {/* Intro banner */}
          <View
            className={`${cardBg} mb-5 rounded-2xl border p-4 ${borderColor} flex-row items-center`}>
            <View className="mr-3 h-11 w-11 items-center justify-center rounded-xl bg-green-100">
              <MaterialCommunityIcons name="gift-outline" size={22} color="#16A34A" />
            </View>
            <View className="flex-1">
              <Text className={`text-base font-bold ${textColor}`}>
                {t('promotions.specialOffer')}
              </Text>
              <Text className={`text-xs ${subtextColor} mt-0.5`}>
                {t('promotions.specialOfferText')}
              </Text>
            </View>
          </View>

          {/* Service selector */}
          <Text className={`text-sm font-semibold ${labelColor} mb-2`}>
            {t('promotions.service')}
          </Text>
          {isLoadingServices ? (
            <View className={`${cardBg} mb-5 rounded-xl border p-6 ${borderColor} items-center`}>
              <ActivityIndicator color={BRAND_GREEN} />
            </View>
          ) : services.length === 0 ? (
            <View className={`${cardBg} mb-5 rounded-xl border p-5 ${borderColor} items-center`}>
              <Ionicons
                name="briefcase-outline"
                size={28}
                color={isDarkMode ? '#4B5563' : '#9CA3AF'}
              />
              <Text className={`${subtextColor} mt-2 text-center text-sm`}>
                {t('promotions.noServicesYet')}
              </Text>
            </View>
          ) : (
            <View className="mb-5">
              {services.map((s) => {
                const selected = serviceId === s.id;
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    key={s.id}
                    activeOpacity={0.75}
                    onPress={() => setServiceId(s.id ?? null)}
                    className={`mb-2 flex-row items-center rounded-xl border px-4 py-3.5 ${
                      selected ? 'border-brand-500 bg-brand-50' : `${borderColor} ${cardBg}`
                    }`}>
                    <View
                      className={`mr-3 h-5 w-5 items-center justify-center rounded-full border-2 ${
                        selected ? 'border-brand-500 bg-brand-500' : 'border-gray-400'
                      }`}>
                      {selected && <Ionicons name="checkmark" size={12} color={ON_BRAND_GREEN} />}
                    </View>
                    <View className="flex-1">
                      <Text
                        className={`text-sm font-semibold ${selected ? 'text-brand-700' : textColor}`}>
                        {s.name ?? t('promotions.service')}
                      </Text>
                      {s.pricing?.basePrice != null && (
                        <Text className={`text-xs ${subtextColor} mt-0.5`}>
                          {t('promotions.basePrice', {
                            price: formatMoney(s.pricing.basePrice, serviceCurrency(s)),
                          })}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Discount type toggle */}
          <Text className={`text-sm font-semibold ${labelColor} mb-2`}>
            {t('promotions.discountTypeLabel')}
          </Text>
          <View
            className={`mb-5 flex-row rounded-xl p-1 ${isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'}`}>
            {[
              {
                type: DiscountType.Percent,
                label: t('promotions.percentage'),
                icon: 'percent' as const,
              },
              {
                type: DiscountType.Fixed,
                label: t('promotions.fixedAmount'),
                icon: 'currency-usd' as const,
              },
            ].map((opt) => {
              const active = discountType === opt.type;
              return (
                <TouchableOpacity
                  accessibilityRole="button"
                  key={opt.type}
                  activeOpacity={0.8}
                  onPress={() => setDiscountType(opt.type)}
                  className={`flex-1 flex-row items-center justify-center rounded-lg py-2.5 ${active ? 'bg-brand-500' : ''}`}>
                  <MaterialCommunityIcons
                    name={opt.icon}
                    size={16}
                    color={active ? ON_BRAND_GREEN : '#9CA3AF'}
                  />
                  <Text
                    className={`ml-1.5 text-sm font-semibold ${active ? 'text-brand-900' : subtextColor}`}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Amount */}
          <Text className={`text-sm font-semibold ${labelColor} mb-2`}>
            {isPercent ? t('promotions.discountPercentage') : t('promotions.discountAmount')}
          </Text>
          <View
            className={`${inputBg} border ${borderColor} mb-5 flex-row items-center rounded-xl px-4`}>
            {/* The currency sits on whichever side its convention calls for; a percentage
              keeps its own trailing "%". */}
            {!isPercent && currencyPrefix ? (
              <Text className={`text-sm font-semibold ${subtextColor} mr-1`}>{currencyPrefix}</Text>
            ) : null}
            <TextInput
              accessibilityLabel={
                isPercent ? t('promotions.discountPercentage') : t('promotions.discountAmount')
              }
              className={`flex-1 py-3.5 text-sm ${textColor}`}
              // See CurrencyInput: an <input> won't shrink below its intrinsic width in a
              // flex row without this, pushing the affix outside the box on web.
              style={{ minWidth: 0 }}
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder={isPercent ? 'e.g. 20' : 'e.g. 10'}
              placeholderTextColor={isDarkMode ? '#6B7280' : '#9CA3AF'}
            />
            {isPercent && <Text className={`text-sm font-semibold ${subtextColor}`}>%</Text>}
            {!isPercent && currencySuffix ? (
              <Text className={`text-sm font-semibold ${subtextColor}`}>{currencySuffix}</Text>
            ) : null}
          </View>

          {/* Date range */}
          <Text className={`text-sm font-semibold ${labelColor} mb-2`}>
            {t('promotions.activePeriod')}
          </Text>
          <View className="mb-2 flex-row gap-3">
            <View className="flex-1">
              <Text className={`text-xs ${subtextColor} mb-1.5`}>{t('promotions.startDate')}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                className={dateField}
                activeOpacity={0.75}
                onPress={() => setShowStartPicker((v) => !v)}>
                <Text className={`text-sm ${textColor}`}>{fmtDate(startDate)}</Text>
                <Ionicons name="calendar-outline" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
            <View className="flex-1">
              <Text className={`text-xs ${subtextColor} mb-1.5`}>{t('promotions.endDate')}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                className={dateField}
                activeOpacity={0.75}
                onPress={() => setShowEndPicker((v) => !v)}>
                <Text className={`text-sm ${endDate ? textColor : subtextColor}`}>
                  {endDate ? fmtDate(endDate) : t('promotions.noEndDate')}
                </Text>
                <Ionicons name="calendar-outline" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
          </View>
          {endDate && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setEndDate(null)}
              activeOpacity={0.7}
              className="mb-2 self-start">
              <Text className={`text-xs font-semibold ${linkText}`}>
                {t('promotions.clearEndDate')}
              </Text>
            </TouchableOpacity>
          )}

          {showStartPicker && (
            <DatePicker
              value={startDate}
              isDarkMode={isDarkMode}
              onChange={(date) => {
                if (date) {
                  const d = startOfDay(date);
                  setStartDate(d);
                  if (endDate && endDate < d) setEndDate(null);
                }
                setShowStartPicker(false);
              }}
              onClose={() => setShowStartPicker(false)}
            />
          )}
          {showEndPicker && (
            <DatePicker
              value={endDate ?? startDate}
              minDate={startDate}
              isDarkMode={isDarkMode}
              onChange={(date) => {
                if (date) setEndDate(startOfDay(date));
                setShowEndPicker(false);
              }}
              onClose={() => setShowEndPicker(false)}
            />
          )}

          {/* Create */}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleCreate}
            disabled={isSubmitting}
            activeOpacity={0.8}
            className="mt-4 items-center rounded-2xl bg-brand-500 py-4"
            style={{ opacity: isSubmitting ? 0.6 : 1 }}>
            {isSubmitting ? (
              <ActivityIndicator color={ON_BRAND_GREEN} />
            ) : (
              <Text className="text-base font-bold text-brand-900">
                {t('promotions.createOffer')}
              </Text>
            )}
          </TouchableOpacity>
        </FormCard>
      </ScrollView>
    </ScreenLayout>
  );
}
