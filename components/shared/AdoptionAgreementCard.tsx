import React from 'react';
import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import AdoptionAgreementDownloads from './AdoptionAgreementDownloads';
import { useLocale } from '../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { useAdoptionAgreementInfo } from '../../hooks/useAdoptionAgreementInfo';
import type { TranslationKey } from '../../i18n';
import { linkTo } from '../../navigation/links';
import {
  AGREEMENT_AFTER_COUNT,
  isAgreementLanguage,
  type AgreementLanguage,
} from '../../services/adoption-agreement';

type Props = {
  /**
   * `list`: the adoption list's card, a link to the page. `listing`: on a listing. `handover`: an
   * accepted request, under the contacts. `completed`: a completed request, for each side.
   */
  variant: 'list' | 'listing' | 'handover' | 'completed';
  /** For `completed`: the adopter gets the duties checklist, the giver a thank-you. */
  role?: 'adopter' | 'giver';
  style?: ViewStyle;
};

/**
 * The agreement where adoption happens (backend `docs/community/adoption-agreement.md` §6.4). The
 * card reads `/info` itself, so the screens that place it pass nothing. "Published" decides what
 * it offers: the downloads appear only then; unpublished it says "available soon"; while `/info`
 * loads or failed it shows its unpublished layout without that line.
 */
export default function AdoptionAgreementCard({ variant, role, style }: Props) {
  const { t, language: appLanguage } = useLocale();
  const navigation = useNavigation<any>();
  const { textColor, subtextColor, cardBg, borderColor, linkText } = useThemeColors();
  const { data: info } = useAdoptionAgreementInfo();
  const language: AgreementLanguage = isAgreementLanguage(appLanguage) ? appLanguage : 'en';
  const published = info?.published === true;
  const unpublished = info?.published === false;

  const page = (lang?: AgreementLanguage) =>
    linkTo(navigation, 'AdoptionAgreement', lang ? { lang } : undefined);

  const pageLink = (key: TranslationKey) => (
    <Text
      accessibilityRole="link"
      {...page()}
      className={`mt-2 text-sm font-semibold ${linkText} underline`}>
      {t(key)}
    </Text>
  );
  const unavailableLine = unpublished ? (
    <Text className={`mt-2 text-sm ${subtextColor}`}>{t('agreement.unavailable')}</Text>
  ) : null;
  const line = (key: TranslationKey) => (
    <Text className={`mt-2 text-sm leading-5 ${subtextColor}`}>{t(key)}</Text>
  );

  // The list card is one link with no controls inside it (a click on one would follow the link).
  if (variant === 'list') {
    return (
      <Pressable
        accessibilityRole="link"
        {...page(language)}
        style={({ hovered }: any) => [{ opacity: hovered ? 0.92 : 1 }, style]}
        className={`flex-row items-center rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
        <Ionicons name="document-text-outline" size={26} color={BRAND_GREEN} />
        <View className="mx-3 flex-1">
          <Text className={`text-base font-semibold ${textColor}`}>{t('agreement.title')}</Text>
          <Text className={`mt-1 text-sm ${subtextColor}`}>{t('agreement.listBody')}</Text>
          {unavailableLine}
        </View>
        <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
      </Pressable>
    );
  }

  const header = (icon: React.ComponentProps<typeof Ionicons>['name'], key: TranslationKey) => (
    <View className="flex-row items-center">
      <Ionicons name={icon} size={22} color={BRAND_GREEN} />
      <Text className={`ml-2 flex-1 text-base font-semibold ${textColor}`}>{t(key)}</Text>
    </View>
  );

  let content: React.ReactNode;
  if (variant === 'listing') {
    content = (
      <>
        {header('document-text-outline', 'agreement.title')}
        {line('agreement.listingBody')}
        {published ? (
          pageLink('agreement.readAndDownload')
        ) : (
          <>
            {unavailableLine}
            {pageLink('agreement.whatItCovers')}
          </>
        )}
      </>
    );
  } else if (variant === 'handover') {
    content = (
      <>
        {header('clipboard-outline', 'agreement.handoverTitle')}
        {published ? line('agreement.handoverBody') : null}
        {line('agreement.handoverDocs')}
        {line('agreement.handoverTrial')}
        {published ? (
          <>
            <View className="mt-3">
              <AdoptionAgreementDownloads info={info} language={language} compact />
            </View>
            <Text
              accessibilityRole="link"
              {...page()}
              className={`text-sm font-semibold ${linkText} underline`}>
              {t('agreement.otherLanguages')}
            </Text>
            {pageLink('agreement.whatItCovers')}
          </>
        ) : (
          <>
            {unavailableLine}
            {pageLink('agreement.whatItCovers')}
          </>
        )}
      </>
    );
  } else {
    const adopter = role !== 'giver';
    content = (
      <>
        {header('heart-outline', 'agreement.completedTitle')}
        {adopter ? (
          <>
            {line('agreement.completedAdopterBody')}
            <View className="mt-2" style={{ gap: 6 }}>
              {Array.from({ length: AGREEMENT_AFTER_COUNT }, (_, i) => (
                <View key={i} className="flex-row">
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={18}
                    color={BRAND_GREEN}
                    style={{ marginTop: 2 }}
                  />
                  <Text className={`ml-2 flex-1 text-sm leading-6 ${subtextColor}`}>
                    {t(`agreement.after${i + 1}` as TranslationKey)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          line('agreement.completedGiverBody')
        )}
        {published ? (
          <>
            {line('agreement.completedKeepCopy')}
            <View className="mt-3">
              <AdoptionAgreementDownloads info={info} language={language} compact />
            </View>
            {pageLink('agreement.readAndDownload')}
          </>
        ) : (
          pageLink('agreement.whatItCovers')
        )}
      </>
    );
  }

  return (
    <View className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`} style={style}>
      {content}
    </View>
  );
}
