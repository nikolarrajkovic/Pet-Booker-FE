import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import AdoptionAgreementContent from '../../../components/shared/AdoptionAgreementContent';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useAdoptionAgreementInfo } from '../../../hooks/useAdoptionAgreementInfo';
import { useLocale } from '../../../context/LocaleContext';
import { isAgreementLanguage, type AgreementLanguage } from '../../../services/adoption-agreement';

export type AdoptionAgreementRouteParams = { lang?: string };
type Params = { AdoptionAgreement: AdoptionAgreementRouteParams };

/**
 * The Responsible Adoption Agreement (`/community/adoption/agreement`, optional `?lang=sr|en|ru`):
 * what it is, why we recommend it for every adoption, what it covers, and its downloads once a
 * lawyer-approved version is published (backend `docs/community/adoption-agreement.md` §6.5).
 * Readable signed in or out; nothing here asks for an account. A reading page: Back goes up to the
 * Community hub when opened cold. It merges dark: nothing links here until adoption goes live.
 */
export default function AdoptionAgreementScreen() {
  const gutter = usePageGutter();
  const { isWebLayout } = useResponsive();
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<Params, 'AdoptionAgreement'>>();
  const { goUp } = useAppNavigation();
  const { bgColor } = useThemeColors();
  const { t, language: appLanguage } = useLocale();
  const { data, error, refresh } = useAdoptionAgreementInfo();

  const asked = route.params?.lang;
  const language: AgreementLanguage = isAgreementLanguage(asked)
    ? asked
    : isAgreementLanguage(appLanguage)
      ? appLanguage
      : 'en';

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('Community')}
      headerTitle={isWebLayout ? t('agreement.title') : t('agreement.shortTitle')}
      headerSubtitle={t('agreement.subtitle')}
      contentBg={bgColor}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingBottom: 32,
          paddingHorizontal: isWebLayout ? gutter.value : 0,
        }}>
        <FormCard>
          <View className={`${isWebLayout ? '' : gutter.px} py-6`}>
            <AdoptionAgreementContent
              info={data}
              loadFailed={!!error && !data}
              onRetry={refresh}
              language={language}
              // Kept in the address, so a reload or a shared link keeps the language.
              onLanguageChange={(lang) => navigation.setParams({ lang })}
            />
          </View>
        </FormCard>
      </ScrollView>
    </ScreenLayout>
  );
}
