import React from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AdoptionAgreementDownloads from './AdoptionAgreementDownloads';
import { useLocale } from '../../context/LocaleContext';
import { useThemeColors } from '../../hooks/useThemeColors';
import type { TranslationKey } from '../../i18n';
import { linkTo } from '../../navigation/links';
import { SUPPORT_EMAIL, emailSupport } from '../../services/support';
import {
  AGREEMENT_AFTER_COUNT,
  AGREEMENT_COVERS_COUNT,
  AGREEMENT_HOW_COUNT,
  AGREEMENT_SECTION_COUNT,
  type AdoptionAgreementInfo,
  type AgreementLanguage,
} from '../../services/adoption-agreement';

type Props = {
  info?: AdoptionAgreementInfo;
  loadFailed?: boolean;
  onRetry?: () => void;
  language: AgreementLanguage;
  onLanguageChange?: (language: AgreementLanguage) => void;
  /**
   * The Terms link at the end of "PetBooker's role". Off in the pop-up over a form: leaving for the
   * Terms page would leave the form, and the form has its own legal line.
   */
  showTermsLink?: boolean;
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/**
 * What the agreement is, why we recommend it, what it covers, how to use it and what the law asks
 * after the handover (backend `docs/community/adoption-agreement.md` §6.4, §6.8). Bundled text: it
 * renders whether or not `/info` answers. The downloads come right after the lead and again at the
 * end. No padding or scroll of its own; the page and the pop-up frame it, as `LegalDocument` is.
 */
export default function AdoptionAgreementContent({
  info,
  loadFailed,
  onRetry,
  language,
  onLanguageChange,
  showTermsLink = true,
}: Props) {
  const { t } = useLocale();
  const navigation = useNavigation<any>();
  const { textColor, subtextColor, linkText } = useThemeColors();

  const title = (n: number) => (
    <Text className={`mb-1.5 text-base font-bold ${textColor}`} accessibilityRole="header">
      {t(`agreement.s${n}Title` as TranslationKey)}
    </Text>
  );
  const body = (n: number) => (
    <Text className={`text-sm leading-6 ${subtextColor}`}>
      {t(`agreement.s${n}Body` as TranslationKey)}
    </Text>
  );
  const items = (prefix: 'covers' | 'how' | 'after', count: number, numbered = false) => (
    <View className="mt-2" style={{ gap: 6 }}>
      {range(count).map((i) => (
        <View key={i} className="flex-row">
          <Text className={`w-6 text-sm leading-6 ${subtextColor}`}>
            {numbered ? `${i}.` : '•'}
          </Text>
          <Text className={`flex-1 text-sm leading-6 ${subtextColor}`}>
            {t(`agreement.${prefix}${i}` as TranslationKey)}
          </Text>
        </View>
      ))}
    </View>
  );

  const lists: Record<number, React.ReactNode> = {
    3: items('covers', AGREEMENT_COVERS_COUNT),
    4: items('how', AGREEMENT_HOW_COUNT, true),
    5: items('after', AGREEMENT_AFTER_COUNT),
  };

  // "Questions about this template …: {email}". The address ends the sentence in every language.
  const contactPrefix = SUPPORT_EMAIL ? t('agreement.contactLine', { email: '' }).trimEnd() : '';

  return (
    <View>
      <Text className={`mb-5 text-sm leading-6 ${textColor}`}>{t('agreement.lead')}</Text>

      <AdoptionAgreementDownloads
        info={info}
        loadFailed={loadFailed}
        onRetry={onRetry}
        language={language}
        onLanguageChange={onLanguageChange}
      />

      {range(AGREEMENT_SECTION_COUNT).map((n) => (
        <View key={n} className="mb-5">
          {title(n)}
          {body(n)}
          {lists[n] ?? null}
          {n === 7 && showTermsLink ? (
            <Text
              accessibilityRole="link"
              {...linkTo(navigation, 'Legal', { doc: 'terms' })}
              className={`mt-2 text-sm font-semibold ${linkText} underline`}>
              {t('legal.termsTitle')}
            </Text>
          ) : null}
        </View>
      ))}

      <AdoptionAgreementDownloads info={info} language={language} compact />

      {SUPPORT_EMAIL ? (
        <Text className={`mt-2 text-sm ${subtextColor}`}>
          {contactPrefix}{' '}
          <Text
            accessibilityRole="link"
            onPress={emailSupport}
            className={`font-semibold ${linkText} underline`}>
            {SUPPORT_EMAIL}
          </Text>
        </Text>
      ) : null}
    </View>
  );
}
