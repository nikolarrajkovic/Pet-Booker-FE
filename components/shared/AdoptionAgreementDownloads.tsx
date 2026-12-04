import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from './Button';
import { useLocale } from '../../context/LocaleContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useThemeColors } from '../../hooks/useThemeColors';
import { formatLongDate } from '../../i18n/dates';
import { parseDateOnly } from '../../services/date-only';
import { followLink } from '../../navigation/links';
import { formatFileSize, openDocument } from '../../services/open-document';
import {
  AGREEMENT_FORMATS,
  AGREEMENT_LANGUAGES,
  adoptionAgreementUrl,
  agreementFile,
  type AdoptionAgreementInfo,
  type AgreementFormat,
  type AgreementLanguage,
} from '../../services/adoption-agreement';

type Props = {
  info?: AdoptionAgreementInfo;
  /** The `/info` load failed and nothing is cached: say so and offer a retry. */
  loadFailed?: boolean;
  onRetry?: () => void;
  language: AgreementLanguage;
  /** Shows the language chips when given. */
  onLanguageChange?: (language: AgreementLanguage) => void;
  /** Just the buttons: no heading, chips, version line or disclaimer. */
  compact?: boolean;
};

/**
 * The agreement's download block (backend `docs/community/adoption-agreement.md` §6.4). **No button
 * without a published version**: a download of a withheld agreement answers a JSON 404, which a
 * button shown on a guess would open in a browser tab. So while `/info` loads it shows nothing; a
 * failed load shows a retry; an unpublished agreement shows "available soon".
 */
export default function AdoptionAgreementDownloads({
  info,
  loadFailed,
  onRetry,
  language,
  onLanguageChange,
  compact,
}: Props) {
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const { textColor, subtextColor, isDarkMode } = useThemeColors();

  if (!info) {
    if (compact || !loadFailed) return null;
    return (
      <View className="mb-4">
        <Text className={`mb-3 text-sm ${subtextColor}`}>{t('agreement.loadFailed')}</Text>
        <Button
          text={t('agreement.retry')}
          variant="outline"
          onPress={() => onRetry?.()}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>
    );
  }

  if (!info.published) {
    // The compact repeat (the page's end, the cards) has nothing to offer: the notice is said once.
    if (compact) return null;
    return (
      <View
        className="mb-4 flex-row items-start rounded-xl px-3 py-3"
        style={{ backgroundColor: isDarkMode ? 'rgba(59,130,246,0.14)' : '#EFF6FF' }}>
        <Ionicons name="time-outline" size={18} color="#2563EB" style={{ marginTop: 1 }} />
        <Text className={`ml-2 flex-1 text-sm ${textColor}`}>{t('agreement.unavailable')}</Text>
      </View>
    );
  }

  const languageName = (l: AgreementLanguage) => t(`languages.${l}`);
  const caption = (format: AgreementFormat) => {
    const text = format === 'pdf' ? t('agreement.pdfCaption') : t('agreement.docxCaption');
    const file = agreementFile(info, language, format);
    const size = file ? formatFileSize(file.sizeBytes, t) : '';
    return size ? t('agreement.withSize', { caption: text, size }) : text;
  };
  const effectiveOn = parseDateOnly(info.effectiveOn);

  return (
    <View className="mb-4">
      {!compact ? (
        <Text className={`mb-3 text-base font-bold ${textColor}`} accessibilityRole="header">
          {t('agreement.downloadTitle')}
        </Text>
      ) : null}

      {!compact && info.isDraft ? (
        <View
          className="mb-3 flex-row items-start rounded-xl px-3 py-3"
          style={{ backgroundColor: isDarkMode ? 'rgba(217,119,6,0.14)' : '#FFFBEB' }}>
          <Ionicons name="construct-outline" size={18} color="#D97706" style={{ marginTop: 1 }} />
          <Text className={`ml-2 flex-1 text-sm ${textColor}`}>{t('agreement.draftNotice')}</Text>
        </View>
      ) : null}

      {!compact && onLanguageChange ? (
        <View className="mb-3">
          <Text className={`mb-2 text-sm font-semibold ${textColor}`}>
            {t('agreement.languageLabel')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {AGREEMENT_LANGUAGES.map((l) => (
              <Button
                key={l}
                text={languageName(l)}
                variant={l === language ? 'secondary' : 'outline'}
                selected={l === language}
                onPress={() => onLanguageChange(l)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View
        style={
          isWebLayout
            ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }
            : { flexDirection: 'column', gap: 12 }
        }>
        {AGREEMENT_FORMATS.map((format) => {
          const url = adoptionAgreementUrl(language, format);
          return (
            <View key={format} style={isWebLayout ? { flex: 1, minWidth: 200 } : undefined}>
              <Button
                text={format === 'pdf' ? t('agreement.downloadPdf') : t('agreement.downloadDocx')}
                variant={format === 'pdf' ? 'primary' : 'outline'}
                href={url}
                onPress={(e) => followLink(e, () => void openDocument(url, t))}
                accessibilityLabel={t('agreement.downloadA11y', {
                  format: format.toUpperCase(),
                  language: languageName(language),
                })}
                accessibilityHint={t('agreement.downloadHint')}
              />
              <Text className={`mt-1 text-xs ${subtextColor}`}>{caption(format)}</Text>
            </View>
          );
        })}
      </View>

      {!compact && effectiveOn ? (
        <Text className={`mt-3 text-xs ${subtextColor}`}>
          {t(info.isDraft ? 'agreement.versionDraft' : 'agreement.version', {
            date: formatLongDate(effectiveOn),
          })}
        </Text>
      ) : null}
      {!compact ? (
        <Text className={`mt-2 text-xs ${subtextColor}`}>{t('agreement.disclaimer')}</Text>
      ) : null}
    </View>
  );
}
