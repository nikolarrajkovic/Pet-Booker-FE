import React from 'react';
import { ScrollView, Text, View, TouchableOpacity } from 'react-native';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import AnimatedCheckmark from '../../../components/shared/AnimatedCheckmark';
import { VerificationProgress, NeedHelpCard, WhileYouWaitCard } from '../components';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';

export default function ApplicationSubmittedScreen() {
  const gutter = usePageGutter();
  // Terminal screen — reset so back can't re-enter the application form.
  const { resetToTab } = useAppNavigation();
  const { isDarkMode, bgColor, cardBg, textColor, subtextColor, borderColor, onHeaderText, hex } =
    useThemeColors();
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();

  const actions = (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => resetToTab('Home')}
        className="mb-3 items-center rounded-2xl bg-brand-500 py-4">
        <Text className="text-lg font-bold text-brand-900">
          {t('applicationSubmitted.backToHome')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => resetToTab('Profile')}
        className={`${isDarkMode ? 'bg-gray-800' : 'bg-gray-100'} items-center rounded-2xl py-4`}>
        <Text className={`${textColor} text-lg font-semibold`}>
          {t('applicationSubmitted.viewProfile')}
        </Text>
      </TouchableOpacity>
    </>
  );

  return (
    <ScreenLayout
      headerVariant="large"
      narrow
      contentBg={bgColor}
      // The web design draws no coloured header, so the white check and title that sit on it on a
      // phone were white on the page's pattern (feedback 2026-10-21): they open the page on a card.
      headerChildren={
        isWebLayout ? undefined : (
          // pb-8 rather than py-4's 16: the rounded content sheet is pulled 32px up over this.
          <View className="items-center pb-8 pt-4">
            <View className="mb-6">
              <AnimatedCheckmark size={96} color={hex.onHeader} ringColor="rgba(255,255,255,0.2)" />
            </View>
            <Text className={`mb-2 text-2xl font-bold ${onHeaderText}`}>
              {t('applicationSubmitted.title')}
            </Text>
            <Text className={`text-center text-base ${onHeaderText}`}>
              {t('applicationSubmitted.subtitle')}
            </Text>
          </View>
        )
      }>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 24,
          paddingBottom: 40,
          paddingHorizontal: gutter.value,
        }}>
        {isWebLayout ? (
          <View
            className={`${cardBg} mb-6 items-center rounded-2xl border ${borderColor} px-6 py-8`}>
            <View className="mb-5">
              <AnimatedCheckmark size={88} isDarkMode={isDarkMode} />
            </View>
            <Text className={`mb-2 text-center text-2xl font-bold ${textColor}`}>
              {t('applicationSubmitted.title')}
            </Text>
            <Text className={`text-center text-base ${subtextColor}`}>
              {t('applicationSubmitted.subtitle')}
            </Text>
          </View>
        ) : null}

        {/* What Happens Next */}
        <View
          className={`${isDarkMode ? 'bg-blue-900/30' : 'bg-blue-50'} mb-6 rounded-2xl border p-5 ${isDarkMode ? 'border-blue-800' : 'border-blue-200'}`}>
          <Text
            className={`text-base font-semibold ${isDarkMode ? 'text-blue-200' : 'text-blue-900'} mb-3`}>
            {t('applicationSubmitted.whatNext')}
          </Text>
          <Text className={`text-sm ${isDarkMode ? 'text-blue-300' : 'text-blue-700'} leading-6`}>
            {t('applicationSubmitted.whatNextBody')}
          </Text>
        </View>

        {/* On a card on the web design, like the rest of the page — not on the bare pattern. */}
        <View
          className={
            isWebLayout ? `${cardBg} mb-6 rounded-2xl border ${borderColor} px-5 pt-5` : undefined
          }>
          <VerificationProgress
            isDarkMode={isDarkMode}
            textColor={textColor}
            subtextColor={subtextColor}
          />
        </View>

        <NeedHelpCard
          isDarkMode={isDarkMode}
          cardBg={cardBg}
          textColor={textColor}
          borderColor={borderColor}
        />

        <WhileYouWaitCard isDarkMode={isDarkMode} />

        {/* The page ends with its actions on the web design; a phone pins them below. */}
        {isWebLayout ? <View className="mt-6">{actions}</View> : null}
      </ScrollView>

      {/* Fixed Bottom Buttons */}
      {isWebLayout ? null : (
        <View className={`${cardBg} border-t ${borderColor} ${gutter.px} py-4`}>{actions}</View>
      )}
    </ScreenLayout>
  );
}
