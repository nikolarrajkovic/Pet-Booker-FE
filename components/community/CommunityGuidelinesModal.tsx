import React from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ResponsiveModal from '../shared/ResponsiveModal';
import { useLocale } from '../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import type { TranslationKey } from '../../i18n';
import {
  COMMUNITY_GUIDELINES_SECTION_COUNT,
  COMMUNITY_GUIDELINES_VERSION,
} from '../../services/community-guidelines';
import NoticeContactLine from './NoticeContactLine';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** With it, an "I accept" button; without it, the text to read. */
  onAccept?: () => void;
  accepting?: boolean;
  /** A line above the text, e.g. "The community guidelines have been updated." */
  notice?: string;
};

/**
 * The Community guidelines (backend `docs/community/forum.md` §4.7, §6.8): six sections, the
 * version, the notice contact, and links to the Terms of Use and the Privacy Policy, which these
 * rules belong to.
 */
export default function CommunityGuidelinesModal({
  visible,
  onClose,
  onAccept,
  accepting,
  notice,
}: Props) {
  const { t } = useLocale();
  const navigation = useNavigation<any>();
  const { hex, textColor, subtextColor, borderColor } = useThemeColors();
  const openLegal = (doc: 'terms' | 'privacy') => {
    onClose();
    navigation.navigate('Legal', { doc });
  };

  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={560}>
      <View style={{ backgroundColor: hex.card, maxHeight: 640 }}>
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <Text
            accessibilityRole="header"
            style={{ color: hex.text, fontSize: 18, fontWeight: '700' }}>
            {t('community.guidelinesTitle')}
          </Text>
          <Text className={`mb-3 mt-1 text-xs ${subtextColor}`}>
            {t('community.guidelinesVersion', { version: COMMUNITY_GUIDELINES_VERSION })}
          </Text>
          {notice ? (
            <View
              style={{
                backgroundColor: '#ECFDF5',
                borderRadius: 10,
                padding: 10,
                marginBottom: 12,
              }}>
              <Text style={{ color: '#065F46', fontSize: 13 }}>{notice}</Text>
            </View>
          ) : null}
          <Text className={`mb-3 text-sm ${textColor}`}>{t('community.guidelinesIntro')}</Text>
          {Array.from({ length: COMMUNITY_GUIDELINES_SECTION_COUNT }, (_, i) => (
            <View key={i} style={{ marginBottom: 12 }}>
              <Text className={`text-sm font-bold ${textColor}`} accessibilityRole="header">
                {t(`community.guidelinesS${i + 1}Title` as TranslationKey)}
              </Text>
              <Text className={`mt-1 text-sm ${textColor}`}>
                {t(`community.guidelinesS${i + 1}Body` as TranslationKey)}
              </Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 16, marginBottom: 8 }}>
            <Text
              accessibilityRole="link"
              onPress={() => openLegal('terms')}
              style={{ color: hex.link, fontWeight: '600', fontSize: 13 }}>
              {t('community.guidelinesTermsLink')}
            </Text>
            <Text
              accessibilityRole="link"
              onPress={() => openLegal('privacy')}
              style={{ color: hex.link, fontWeight: '600', fontSize: 13 }}>
              {t('community.guidelinesPrivacyLink')}
            </Text>
          </View>
          <NoticeContactLine />
        </ScrollView>
        <View
          className={borderColor}
          style={{ flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            disabled={accepting}
            className={borderColor}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              borderWidth: 1,
              paddingVertical: 12,
            }}>
            <Text className={textColor} style={{ fontWeight: '600' }}>
              {t('community.close')}
            </Text>
          </TouchableOpacity>
          {onAccept ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onAccept}
              disabled={accepting}
              style={{
                flex: 1,
                alignItems: 'center',
                borderRadius: 12,
                backgroundColor: BRAND_GREEN,
                paddingVertical: 12,
                opacity: accepting ? 0.6 : 1,
              }}>
              {accepting ? (
                <ActivityIndicator color={ON_BRAND_GREEN} />
              ) : (
                <Text style={{ color: ON_BRAND_GREEN, fontWeight: '600' }}>
                  {t('community.guidelinesAccept')}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </ResponsiveModal>
  );
}
