import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ResponsiveModal from './ResponsiveModal';
import AdoptionAgreementContent from './AdoptionAgreementContent';
import { useResponsive } from '../../hooks/useResponsive';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useBottomInset, useTopInset } from '../../hooks/useSafeAreaSpacing';
import { useAdoptionAgreementInfo } from '../../hooks/useAdoptionAgreementInfo';
import { useLocale } from '../../context/LocaleContext';
import { isAgreementLanguage, type AgreementLanguage } from '../../services/adoption-agreement';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * The agreement page's text in a pop-up, over the form that links to it (the adoption request's
 * consent box), so reading it doesn't leave the form. Built like `LegalDocumentModal`: a
 * full-screen sheet on a phone, a dialog on the web.
 */
export default function AdoptionAgreementModal({ visible, onClose }: Props) {
  const { isWebLayout } = useResponsive();
  const { cardBg, textColor, borderColor, isDarkMode } = useThemeColors();
  const { t, language: appLanguage } = useLocale();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const info = useAdoptionAgreementInfo();
  const startLanguage: AgreementLanguage = isAgreementLanguage(appLanguage) ? appLanguage : 'en';
  const [language, setLanguage] = useState<AgreementLanguage>(startLanguage);
  useEffect(() => {
    if (visible) setLanguage(startLanguage);
  }, [visible, startLanguage]);

  return (
    <ResponsiveModal visible={visible} onClose={onClose} dialogWidth={680}>
      <View
        className={`flex-row items-center justify-between border-b ${isWebLayout ? 'px-6' : 'px-4'} py-4 ${borderColor} ${cardBg}`}
        style={isWebLayout ? undefined : { paddingTop: topInset + 16 }}>
        <Text
          className={`mr-3 flex-1 text-xl font-bold ${textColor}`}
          accessibilityRole="header"
          numberOfLines={2}>
          {t('agreement.title')}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          hitSlop={8}
          className="h-9 w-9 items-center justify-center rounded-full">
          <Ionicons name="close" size={24} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
        </TouchableOpacity>
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: isWebLayout ? 24 : 16,
          paddingTop: 20,
          paddingBottom: 24 + bottomInset,
        }}>
        <AdoptionAgreementContent
          info={info.data}
          loadFailed={!!info.error && !info.data}
          onRetry={info.refresh}
          language={language}
          onLanguageChange={setLanguage}
          showTermsLink={false}
        />
      </ScrollView>
    </ResponsiveModal>
  );
}
