import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import CommunityGuidelinesModal from './CommunityGuidelinesModal';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
};

/**
 * The guidelines box on a first post's form (backend `docs/community/forum.md` §6.4): "I have read
 * and accept the community guidelines", the link opening the text. Forms show it while the
 * member must accept; the form then calls `acceptCommunityGuidelines()` before posting.
 */
export default function CommunityGuidelinesAgreement({ checked, onChange, error }: Props) {
  const { t } = useLocale();
  const { textColor, hex } = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 12 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={t('community.guidelinesAgreePrefix') + t('community.guidelinesLink')}
        onPress={() => onChange(!checked)}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
        <Ionicons
          name={checked ? 'checkbox' : 'square-outline'}
          size={22}
          color={checked ? BRAND_GREEN : error ? '#EF4444' : '#9CA3AF'}
        />
        <Text className={`ml-2 flex-1 text-sm ${textColor}`}>
          {t('community.guidelinesAgreePrefix')}
          <Text
            accessibilityRole="link"
            onPress={() => setOpen(true)}
            style={{ color: hex.link, fontWeight: '600' }}>
            {t('community.guidelinesLink')}
          </Text>
          <Text style={{ color: '#EF4444' }}> *</Text>
        </Text>
      </Pressable>
      {error ? <Text className="text-xs text-red-500">{error}</Text> : null}
      <CommunityGuidelinesModal visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}
