import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  BRAND_GREEN,
  ON_BRAND_GREEN,
  themeColors,
  useThemeColors,
} from '../../../hooks/useThemeColors';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ServicePhoto from '../../../components/shared/ServicePhoto';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import {
  getServices,
  deleteService,
  ServiceDto,
  serviceCurrency,
} from '../../../services/services';
import { getErrorMessage } from '../../../services/http';
import { formatMoney } from '../../../services/currency';
import { serviceDtoToUi, UiService, additionalServiceTitle } from '../serviceModel';
import { providerTypeValue } from '../../../services/service-providers';
import { AdditionalServiceChargeType } from '../../../services/service-addons';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';
import IllustratedEmptyState from '../../../components/shared/IllustratedEmptyState';

// Extras are provider-named free text now, so there's no fixed name→icon table to key off.
// A per-distance extra is a trip, everything else is a generic service.
const addonIcon = (chargeType: number) =>
  chargeType === AdditionalServiceChargeType.PerDistance
    ? 'car-outline'
    : 'checkmark-circle-outline';

export default function MyServicesScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const { currentUser } = useAuth();
  const { isDarkMode, hex } = useThemeColors();
  const { showError } = useToast();
  const { t, tPlural } = useLocale();
  // The partner's own provider id comes straight from /auth/me (0 → none).
  const providerId = currentUser?.serviceProviderId || null;
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!providerId) {
      setServices([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      setServices(await getServices({ serviceProviderId: providerId }));
    } catch (e: any) {
      setError(e?.message ?? t('myServices.loadFailed'));
    } finally {
      setIsLoading(false);
    }
  }, [providerId, t]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        if (!cancelled) await load();
      })();
      return () => {
        cancelled = true;
      };
    }, [load])
  );

  const handleDelete = (id: string) => {
    showAlert(t('myServices.deleteTitle'), t('myServices.deleteMsg'), [
      { text: t('myServices.cancel'), style: 'cancel' },
      {
        text: t('myServices.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteService(Number(id));
            await load();
          } catch (e) {
            showError(getErrorMessage(e, t('myServices.deleteFailed')));
          }
        },
      },
    ]);
  };

  const handleEdit = (dto: ServiceDto) => {
    (navigation as any).navigate('AddEditService', {
      mode: 'edit',
      serviceDto: dto,
      serviceProviderId: providerId,
    });
  };

  const addNewButton = (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={!providerId}
      onPress={() =>
        (navigation as any).navigate('AddEditService', {
          mode: 'add',
          serviceProviderId: providerId,
        })
      }
      className="flex-row items-center rounded-full bg-white/20 px-3 py-1.5"
      style={{ opacity: providerId ? 1 : 0.5 }}>
      <Ionicons name="add" size={16} color="white" />
      <Text className="ml-1 text-sm font-semibold text-white">{t('myServices.addNew')}</Text>
    </TouchableOpacity>
  );

  /**
   * The same action, with contrast that suits the surface it lands on.
   *
   * The phone header is a green slab, so the button above is white-on-translucent. The web page
   * header sits on the light page ground, where exactly that styling is white on near-white — the
   * control was there and legible to nobody.
   */
  const addNewButtonWeb = (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={!providerId}
      onPress={() =>
        (navigation as any).navigate('AddEditService', {
          mode: 'add',
          serviceProviderId: providerId,
        })
      }
      className="flex-row items-center rounded-full bg-brand-500 px-4 py-2"
      style={{ opacity: providerId ? 1 : 0.5 }}>
      <Ionicons name="add" size={16} color={ON_BRAND_GREEN} />
      <Text className="ml-1 text-sm font-semibold text-brand-900">{t('myServices.addNew')}</Text>
    </TouchableOpacity>
  );

  const subtitle = isLoading
    ? t('myServices.loading')
    : // "Active" leaves out the ones the partner paused.
      tPlural(services.filter((s) => s.isActive !== false).length, {
        one: 'myServices.activeOne',
        few: 'myServices.activeFew',
        many: 'myServices.activeMany',
      });

  return (
    <ScreenLayout
      showBackButton
      headerTitle={t('myServices.title')}
      headerSubtitle={subtitle}
      rightAction={addNewButton}
      webHeaderRight={addNewButtonWeb}
      contentBg={isDarkMode ? 'bg-[#0f1621]' : 'bg-gray-50'}>
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className={`${gutter.px} py-4`} style={{ gap: 16 }}>
          {isLoading ? (
            <View style={{ alignItems: 'center', paddingVertical: 64 }}>
              <ActivityIndicator size="large" color={BRAND_GREEN} />
            </View>
          ) : error ? (
            <View style={{ alignItems: 'center', paddingVertical: 48 }}>
              <Ionicons
                name="alert-circle-outline"
                size={56}
                color={isDarkMode ? '#6B7280' : '#9CA3AF'}
              />
              <Text style={{ color: hex.subtext, textAlign: 'center', marginTop: 12 }}>
                {error}
              </Text>
            </View>
          ) : !providerId ? (
            <View style={{ alignItems: 'center', paddingVertical: 48 }}>
              <Ionicons
                name="briefcase-outline"
                size={56}
                color={isDarkMode ? '#6B7280' : '#9CA3AF'}
              />
              <Text style={{ color: hex.subtext, textAlign: 'center', marginTop: 12 }}>
                {t('myServices.noProvider')}
              </Text>
            </View>
          ) : services.length === 0 ? (
            // A new partner's first stop: an invitation with the one button that matters, as My
            // Pets has. It was a grey line on the pattern pointing at a header button.
            <IllustratedEmptyState
              image={require('../../../assets/empty-pets.png')}
              title={t('myServices.emptyTitle')}
              body={t('myServices.emptyBody')}
              actionLabel={t('myServices.emptyCta')}
              onAction={() =>
                (navigation as any).navigate('AddEditService', {
                  mode: 'add',
                  serviceProviderId: providerId,
                })
              }
            />
          ) : (
            // These cards have no bottom margin of their own — the wrapping View's `gap` supplies
            // the spacing — so the grid owns both axes here, unlike the moderation lists.
            <ResponsiveGrid columns={{ mobile: 1, tablet: 2, desktop: 2, wide: 3 }} gap={16}>
              {services.map((dto) => {
                const ui = serviceDtoToUi(dto);
                return (
                  <ServiceListCard
                    key={ui.id}
                    service={ui}
                    notBookable={dto.isBookable === false}
                    paused={dto.isActive === false}
                    currency={serviceCurrency(dto)}
                    isDarkMode={isDarkMode}
                    onEdit={() => handleEdit(dto)}
                    onDelete={() => handleDelete(ui.id)}
                  />
                );
              })}
            </ResponsiveGrid>
          )}
        </View>
      </ScrollView>
    </ScreenLayout>
  );
}

function ServiceListCard({
  service,
  currency,
  isDarkMode,
  notBookable,
  paused,
  onEdit,
  onDelete,
}: {
  service: UiService;
  /** No working hours (or paused): customers see it as unavailable and cannot book it. */
  notBookable?: boolean;
  /** Switched off by the partner (the editor's "Taking bookings"). */
  paused?: boolean;
  /** The service's own currency; omit to use the partner's display preference. */
  currency?: string | null;
  isDarkMode: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { cardBg, textColor, subtextColor, inputBg: pricingBg, linkText } = themeColors(isDarkMode);
  const { t, tPlural, tEnum } = useLocale();

  const enabledAdditional = service.additionalServices.filter((s) => s.enabled);
  // `service.type` is the English enum label (a form data key) — localize display only.
  const typeValue = providerTypeValue(service.type);
  const typeLabel = typeValue != null ? tEnum('serviceProviderType', typeValue) : service.type;
  // UiService keeps prices as the raw strings the form edits, so parse before formatting.
  const money = (raw: string | undefined) => formatMoney(parseFloat(raw ?? '') || 0, currency);
  // See UiService.hasPricingOptions: false means the single tier below is editor scaffolding.
  const hasRealPricingOptions = service.hasPricingOptions;
  // Extra names are free text the provider typed — nothing to localize, show as-is.

  return (
    <View
      className={`${cardBg} overflow-hidden rounded-2xl`}
      style={{
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      }}>
      {/* The partner sees the photo the way customers do: whole, not its middle band. */}
      <ServicePhoto
        uri={service.images[0]}
        thumbWidth={960}
        radiusClass="rounded-none"
        iconSize={52}
        style={{ height: 180, width: '100%' }}>
        {/* Edit / Delete overlay buttons */}
        <View className="absolute right-3 top-3 flex-row" style={{ gap: 8 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('myServices.editA11y', { name: service.name })}
            onPress={onEdit}
            className="h-9 w-9 items-center justify-center rounded-full bg-white"
            style={{ elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4 }}>
            <Ionicons name="pencil" size={15} color="#374151" />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('myServices.deleteA11y', { name: service.name })}
            onPress={onDelete}
            className="h-9 w-9 items-center justify-center rounded-full bg-red-500"
            style={{ elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4 }}>
            <Ionicons name="trash-outline" size={15} color="white" />
          </TouchableOpacity>
        </View>
      </ServicePhoto>

      {/* Card Content */}
      <View className="p-4">
        {/* Service type badge */}
        <View
          className="mb-2 self-start rounded-full px-3 py-0.5"
          style={{ backgroundColor: '#E6F9F1', borderWidth: 1, borderColor: '#86EFAC' }}>
          <Text style={{ color: '#16A34A', fontSize: 11, fontWeight: '600' }}>{typeLabel}</Text>
        </View>

        {/* Name */}
        <Text className={`text-base font-bold ${textColor} mb-1`}>{service.name}</Text>

        {/* Paused by the partner: said as that, not as missing hours. */}
        {paused ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onEdit}
            className={`mb-3 flex-row items-center rounded-xl border px-3 py-2 ${
              isDarkMode ? 'border-gray-600 bg-[#243447]' : 'border-gray-300 bg-gray-100'
            }`}>
            <Ionicons name="pause-circle-outline" size={16} color="#6B7280" />
            <Text
              className={`ml-2 flex-1 text-xs font-medium ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>
              {t('myServices.pausedNote')}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Customers cannot book a service with no working hours; tell the partner why. */}
        {notBookable && !paused ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onEdit}
            className="mb-3 flex-row items-center rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <Ionicons name="warning-outline" size={16} color="#B45309" />
            <Text className="ml-2 flex-1 text-xs font-medium text-amber-800">
              {t('myServices.notBookableWarning')}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Description */}
        <Text className={`text-sm ${subtextColor} mb-3`} numberOfLines={2}>
          {service.description}
        </Text>

        {/* Rating row */}
        <View className="mb-3 flex-row items-center">
          <Ionicons name="star" size={14} color="#FBBF24" />
          <Text className={`text-sm font-semibold ${textColor} ml-1`}>
            {service.rating.toFixed(1)}
          </Text>
          <Text className={`text-sm ${subtextColor} ml-0.5`}>({service.reviews})</Text>
          {service.bookings != null ? (
            <>
              <View className="mx-2 h-1 w-1 rounded-full bg-gray-400" />
              <Text className={`text-sm ${subtextColor}`}>
                {tPlural(service.bookings, {
                  one: 'myServices.bookingsCountOne',
                  few: 'myServices.bookingsCountFew',
                  many: 'myServices.bookingsCount',
                })}
              </Text>
            </>
          ) : null}
        </View>

        {/* Pricing section.
            A service with no pricing options gets ONE synthetic tier named "Standard" so the
            editor has a price row to bind to (see `serviceDtoToUi`). That is editor scaffolding,
            not data \u2014 rendering it here advertised a tier the provider never created and that no
            customer ever sees. Show the plain price in that case, the real list when there is one. */}
        <View className={`${pricingBg} mb-3 rounded-xl p-3`}>
          <Text className={`text-xs font-semibold ${subtextColor} mb-2`}>
            {hasRealPricingOptions ? t('myServices.pricingOptions') : t('myServices.price')}
          </Text>
          <View className="flex-row flex-wrap" style={{ gap: 4 }}>
            {hasRealPricingOptions ? (
              service.pricingTiers.map((tier, i) => (
                <Text key={i} className={`text-sm ${textColor}`}>
                  {tier.duration}:{' '}
                  <Text className={`font-semibold ${linkText}`}>{money(tier.price)}</Text>
                  {i < service.pricingTiers.length - 1 ? (
                    <Text className={subtextColor}>{'  \u2022'}</Text>
                  ) : null}
                </Text>
              ))
            ) : (
              <Text className={`text-sm font-semibold ${linkText}`}>
                {money(service.pricingTiers[0]?.price ?? '0')}
              </Text>
            )}
          </View>
        </View>

        {/* Additional Services */}
        {enabledAdditional.length > 0 && (
          <View>
            <Text className={`text-xs font-semibold ${subtextColor} mb-2`}>
              {t('myServices.additionalServices')}
            </Text>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
              {enabledAdditional.map((svc, i) => (
                <View key={i} className={`flex-row items-center ${pricingBg} rounded-lg px-2 py-1`}>
                  <Ionicons name={addonIcon(svc.chargeType) as any} size={13} color="#6B7280" />
                  <Text className={`text-xs ${subtextColor} ml-1`}>
                    {additionalServiceTitle(t, tEnum, svc)}
                    {/* A per-distance extra has no single price until a trip is known, so show
                        its base fee with a "+" to signal the per-km part. */}
                    {svc.chargeType === AdditionalServiceChargeType.PerDistance
                      ? parseFloat(svc.baseFee ?? '') > 0
                        ? ` ${money(svc.baseFee)}+`
                        : ''
                      : parseFloat(svc.price) > 0
                        ? ` ${money(svc.price)}`
                        : ''}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
