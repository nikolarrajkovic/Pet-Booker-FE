import React from 'react';
import { Pressable, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';

type Props = {
  onPress: (event?: any) => void;
  href?: string;
  /**
   * `header`: the pill in the phone's green header (white on translucent); `page`: the web page
   * title's pill (brand on the light ground); `block`: a full-width outlined button in the page.
   */
  variant: 'header' | 'page' | 'block';
  label?: string;
};

/** "Add record", in the three places the health screens offer it. */
export default function AddRecordButton({ onPress, href, variant, label }: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const text = label ?? t('health.addRecord');

  if (variant === 'block') {
    return (
      <Pressable
        accessibilityRole={href ? 'link' : 'button'}
        {...(href ? { href } : {})}
        onPress={onPress}
        style={({ hovered }: any) => ({
          minHeight: 44,
          marginTop: 8,
          marginBottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: hex.border,
          backgroundColor: hovered ? hex.inputBg : hex.card,
        })}>
        <Ionicons name="add" size={18} color={BRAND_GREEN} />
        <Text style={{ fontSize: 14, fontWeight: '600', color: hex.link }}>{text}</Text>
      </Pressable>
    );
  }

  const onHeader = variant === 'header';
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      className={
        onHeader
          ? 'flex-row items-center rounded-full bg-white/20 px-3 py-1.5'
          : 'flex-row items-center rounded-full bg-brand-500 px-4 py-2'
      }>
      <Ionicons name="add" size={16} color={ON_BRAND_GREEN} />
      <Text className="ml-1 text-sm font-semibold text-brand-900">{text}</Text>
    </TouchableOpacity>
  );
}
