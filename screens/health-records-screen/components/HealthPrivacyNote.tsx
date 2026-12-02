import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';

/**
 * "Only you can see your pets' health records": the promise the area rests on, with a real link to
 * the Privacy Policy, whose health section says how the data is kept.
 */
export default function HealthPrivacyNote() {
  const { t } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const navigation = useNavigation<any>();
  const link = linkTo(navigation, 'Legal', { doc: 'privacy' });

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
        backgroundColor: isDarkMode ? '#16301f' : '#E6FAF0',
      }}>
      <Ionicons name="lock-closed-outline" size={18} color={BRAND_GREEN} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={{ fontSize: 13, color: hex.text, lineHeight: 18 }}>
          {t('health.privateNote')}
        </Text>
        <Pressable
          {...({ href: link.href } as object)}
          onPress={link.onPress}
          accessibilityRole="link"
          style={{ marginTop: 4, alignSelf: 'flex-start' }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: BRAND_GREEN }}>
            {t('health.privacyLink')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
