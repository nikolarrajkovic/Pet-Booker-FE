import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';

type Props = {
  /** The earlier appointments this service can be tied to, with what the customer reads. */
  options: { key: string; label: string }[];
  selected: string[];
  onToggle: (key: string) => void;
};

/**
 * "Go ahead only with…" under a service at Review (2026-12-21): tick the earlier bookings this one
 * depends on. If a ticked one is declined or not answered, this one is called off and refunded.
 * Nothing ticked books it on its own.
 */
export default function LinkChoice({ options, selected, onToggle }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, hex } = useThemeColors();
  if (options.length === 0) return null;
  return (
    <View className="mt-2">
      <Text className={`text-sm font-semibold ${textColor}`}>{t('reviewBooking.linkTitle')}</Text>
      <Text className={`mb-2 mt-1 text-xs leading-5 ${subtextColor}`}>
        {t('reviewBooking.linkHelp')}
      </Text>
      {options.map((option) => {
        const checked = selected.includes(option.key);
        return (
          <TouchableOpacity
            key={option.key}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => onToggle(option.key)}
            className="flex-row items-center py-2">
            <Ionicons
              name={checked ? 'checkbox' : 'square-outline'}
              size={22}
              color={checked ? hex.link : hex.subtext}
            />
            <Text className={`ml-2 flex-1 text-sm ${textColor}`}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
