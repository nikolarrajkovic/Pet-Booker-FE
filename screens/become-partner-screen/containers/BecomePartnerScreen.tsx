import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useCurrency } from '../../../hooks/useCurrency';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import { getPlatformStats, type PlatformStats } from '../../../services/stats';
import { BenefitCard, HowItWorksStep } from '../components';
import { usePageGutter } from '../../../hooks/usePageGutter';

// Titles/descriptions are translation keys, resolved with t() at render.
const benefits = [
  {
    id: 1,
    icon: 'cash-outline',
    iconType: 'ionicons',
    titleKey: 'becomePartner.benefit1Title',
    descKey: 'becomePartner.benefit1Desc',
    color: BRAND_GREEN,
    bgColor: '#E6F9F0',
  },
  {
    id: 2,
    icon: 'calendar-outline',
    iconType: 'ionicons',
    titleKey: 'becomePartner.benefit2Title',
    descKey: 'becomePartner.benefit2Desc',
    color: '#3B82F6',
    bgColor: '#EFF6FF',
  },
  {
    id: 3,
    icon: 'trending-up',
    iconType: 'ionicons',
    titleKey: 'becomePartner.benefit3Title',
    descKey: 'becomePartner.benefit3Desc',
    color: '#A855F7',
    bgColor: '#F3E8FF',
  },
  {
    id: 4,
    icon: 'shield-checkmark-outline',
    iconType: 'ionicons',
    titleKey: 'becomePartner.benefit4Title',
    descKey: 'becomePartner.benefit4Desc',
    color: '#F97316',
    bgColor: '#FFF7ED',
  },
];

const howItWorks = [
  { id: 1, step: '1', titleKey: 'becomePartner.step1Title', descKey: 'becomePartner.step1Desc' },
  { id: 2, step: '2', titleKey: 'becomePartner.step2Title', descKey: 'becomePartner.step2Desc' },
  { id: 3, step: '3', titleKey: 'becomePartner.step3Title', descKey: 'becomePartner.step3Desc' },
];

const requirements = [
  { id: 1, textKey: 'becomePartner.req1' },
  { id: 2, textKey: 'becomePartner.req2' },
  { id: 3, textKey: 'becomePartner.req3' },
  { id: 4, textKey: 'becomePartner.req4' },
];

/**
 * Shortens a headline figure the way a marketing stat reads: 12400 → "12.4K", 8 → "8".
 * Kept out of the currency helpers deliberately — this abbreviates the NUMBER; attaching
 * the symbol to the result is `useCurrency().wrap`'s job (see Money & Currency in CLAUDE.md).
 */
function compactFigure(value: number): string {
  if (value >= 1_000_000) return `${trimZero(value / 1_000_000)}M`;
  if (value >= 1_000) return `${trimZero(value / 1_000)}K`;
  return String(Math.round(value));
}

/** One decimal, with a trailing ".0" dropped — "1.2K", not "1.2K"/"2.0K" side by side. */
function trimZero(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '');
}

export default function BecomePartnerScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const {
    isDarkMode,
    cardBg,
    bgColor: contentBg,
    textColor,
    subtextColor,
    borderColor,
    linkText,
  } = useThemeColors();
  const { t } = useLocale();
  const scrollY = useRef(new Animated.Value(0)).current;

  // Platform figures for the stats card above "Why Partner with Us". Fail-soft: this is
  // secondary marketing data, so a failure hides the card rather than blocking the pitch —
  // the alternative (leaving the old hardcoded 10K+/2K/4.8 in place) would state numbers
  // the platform can't back.
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const { money } = useCurrency(stats?.currency);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const platform = await getPlatformStats();
        if (!cancelled) setStats(platform);
      } catch {
        if (!cancelled) setStats(null);
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // One entry per figure the backend can actually back — a rating with no reviews behind it
  // and an earnings average with no paid partners behind it both come back as 0, which is an
  // absence of data rather than a measurement, so those tiles are dropped instead of shown.
  const statTiles: { key: string; value: string; line1: string; line2: string }[] = stats
    ? [
        ...(stats.activePartners > 0
          ? [
              {
                key: 'partners',
                value: compactFigure(stats.activePartners),
                line1: t('becomePartner.statActive'),
                line2: t('becomePartner.statProviders'),
              },
            ]
          : []),
        ...(stats.totalReviews > 0
          ? [
              {
                key: 'rating',
                value: `${stats.averageProviderRating.toFixed(1)}★`,
                line1: t('becomePartner.statProvider'),
                line2: t('becomePartner.statRating'),
              },
            ]
          : []),
      ]
    : [];

  // The earnings figure is shown in full on its own line, whatever it is (app review
  // 2026-11-13): squeezed into a third of the row it was rounded to "12K", which no partner's
  // month ever is, and a small real figure is still the real one.
  const earnings =
    stats && stats.earningPartners > 0 && stats.averageMonthlyPartnerEarnings > 0
      ? money(stats.averageMonthlyPartnerEarnings)
      : null;

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      headerTitle={t('becomePartner.title')}
      headerSubtitle={t('becomePartner.subtitle')}
      contentBg={contentBg}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 24,
          paddingBottom: 40,
          paddingHorizontal: gutter.value,
        }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: false,
        })}
        scrollEventThrottle={16}>
        {/* Stats Card — real platform figures (GET /api/stats/platform) */}
        {statsLoading ? (
          <View className={`${cardBg} mb-6 items-center rounded-2xl border p-6 ${borderColor}`}>
            <ActivityIndicator color={BRAND_GREEN} />
          </View>
        ) : statTiles.length > 0 || earnings ? (
          <View className={`${cardBg} mb-6 rounded-2xl border p-6 ${borderColor}`}>
            <View className="flex-row justify-around">
              {statTiles.map((tile, index) => (
                <React.Fragment key={tile.key}>
                  {index > 0 && <View className="w-px bg-gray-200" />}
                  <View className="items-center">
                    <Text className={`text-2xl font-bold ${linkText}`}>{tile.value}</Text>
                    <Text className={`text-xs ${subtextColor} mt-1`}>{tile.line1}</Text>
                    <Text className={`text-xs ${subtextColor}`}>{tile.line2}</Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
            {earnings ? (
              <View
                testID="partner-earnings"
                className={`items-center ${statTiles.length > 0 ? `mt-5 border-t pt-5 ${borderColor}` : ''}`}>
                <Text className={`text-2xl font-bold ${linkText}`}>{earnings}</Text>
                <Text className={`text-xs ${subtextColor} mt-1 text-center`}>
                  {t('becomePartner.statEarningsLine', { months: stats!.earningsWindowMonths })}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Why Partner with Us */}
        <Text className={`text-xl font-bold ${textColor} mb-4`}>
          {t('becomePartner.whyPartner')}
        </Text>
        {benefits.map((benefit) => (
          <BenefitCard
            key={benefit.id}
            icon={benefit.icon}
            title={t(benefit.titleKey as any)}
            description={t(benefit.descKey as any)}
            color={benefit.color}
            bgColor={benefit.bgColor}
            isDarkMode={isDarkMode}
            cardBg={cardBg}
            textColor={textColor}
            subtextColor={subtextColor}
            borderColor={borderColor}
          />
        ))}

        {/* How It Works */}
        <Text className={`text-xl font-bold ${textColor} mb-4 mt-6`}>
          {t('becomePartner.howItWorks')}
        </Text>
        {howItWorks.map((item, index) => (
          <HowItWorksStep
            key={item.id}
            step={item.step}
            title={t(item.titleKey as any)}
            description={t(item.descKey as any)}
            isLast={index === howItWorks.length - 1}
            textColor={textColor}
            subtextColor={subtextColor}
          />
        ))}

        {/* Requirements */}
        <Text className={`text-xl font-bold ${textColor} mb-4 mt-6`}>
          {t('becomePartner.requirements')}
        </Text>
        <View className={`${isDarkMode ? 'bg-[#243447]' : 'bg-blue-50'} mb-6 rounded-2xl p-4`}>
          {requirements.map((req) => (
            <View key={req.id} className="mb-3 flex-row items-start last:mb-0">
              <Ionicons
                name="star"
                size={16}
                color="#3B82F6"
                style={{ marginTop: 2, marginRight: 8 }}
              />
              <Text className={`flex-1 text-sm ${isDarkMode ? 'text-blue-200' : 'text-blue-900'}`}>
                {t(req.textKey as any)}
              </Text>
            </View>
          ))}
        </View>

        {/* The testimonial card that sat here quoted "Sarah Johnson, Dog Walker, San Francisco" —
            an invented person, an invented quote about earnings, and a city this Belgrade-first
            product does not operate in. Removed rather than replaced: a recruiting page should not
            carry a made-up endorsement, and there is no real one to put in its place yet. */}
      </ScrollView>

      {/* Fixed Bottom Button */}
      <View className={`${cardBg} border-t ${borderColor} ${gutter.px} py-4`}>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => (navigation as any).navigate('PartnerApplication')}
          className="items-center rounded-2xl bg-brand-500 py-4">
          <Text className="text-lg font-bold text-brand-900">{t('becomePartner.getStarted')}</Text>
        </TouchableOpacity>
      </View>
    </ScreenLayout>
  );
}
