import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { usePageGutter } from '../../../hooks/usePageGutter';

interface PaymentMethodSelectorProps {
  isDarkMode: boolean;
  textColor: string;
  subtextColor: string;
  borderColor: string;
  selectedMethod: string;
  onSelectMethod: (method: string) => void;
  /** The ways to choose from (app review 2026-11-13, finding 22; paymentPlan.ts). */
  allowCard?: boolean;
  allowCash?: boolean;
  /** Services paid their one way whatever is chosen, named under the choice. */
  fixed?: { name: string; way: 'online' | 'cash' }[];
}

export default function PaymentMethodSelector({
  isDarkMode,
  textColor,
  subtextColor,
  borderColor,
  selectedMethod,
  onSelectMethod,
  allowCard = true,
  allowCash = true,
  fixed = [],
}: PaymentMethodSelectorProps) {
  const gutter = usePageGutter();
  const { t } = useLocale();
  return (
    <View className={`border-t ${gutter.px} py-5 ${borderColor}`}>
      <Text className={`text-base font-semibold ${textColor} mb-4`}>
        {t('reviewBooking.paymentMethod')}
      </Text>
      {allowCard ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => onSelectMethod('online')}
          className={`mb-3 flex-row items-center rounded-2xl border-2 p-4 ${selectedMethod === 'online' ? 'border-brand-500 bg-brand-50' : isDarkMode ? 'border-gray-800 bg-[#1a2332]' : 'border-gray-200 bg-white'}`}>
          <View
            className={`mr-3 h-12 w-12 items-center justify-center rounded-xl ${selectedMethod === 'online' ? 'bg-brand-500' : isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'}`}>
            <MaterialCommunityIcons
              name="credit-card"
              size={24}
              color={selectedMethod === 'online' ? 'white' : '#6B7280'}
            />
          </View>
          <View className="flex-1">
            <Text className={`text-base font-semibold ${textColor}`}>
              {t('reviewBooking.payOnline')}
            </Text>
            <Text className={`text-sm ${subtextColor}`}>{t('reviewBooking.cardOnly')}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
      {allowCash ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => onSelectMethod('cash')}
          className={`flex-row items-center rounded-2xl border-2 p-4 ${selectedMethod === 'cash' ? 'border-brand-500 bg-brand-50' : isDarkMode ? 'border-gray-800 bg-[#1a2332]' : 'border-gray-200 bg-white'}`}>
          <View
            className={`mr-3 h-12 w-12 items-center justify-center rounded-xl ${selectedMethod === 'cash' ? 'bg-brand-500' : isDarkMode ? 'bg-[#243447]' : 'bg-gray-100'}`}>
            <MaterialCommunityIcons
              name="cash"
              size={24}
              color={selectedMethod === 'cash' ? 'white' : '#6B7280'}
            />
          </View>
          <View className="flex-1">
            <Text className={`text-base font-semibold ${textColor}`}>
              {t('reviewBooking.payWithCash')}
            </Text>
            <Text className={`text-sm ${subtextColor}`}>{t('reviewBooking.payOnService')}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
      {allowCard !== allowCash ? (
        <Text className={`mt-1 text-xs ${subtextColor}`}>
          {allowCard ? t('reviewBooking.cardOnly') : t('reviewBooking.cashOnly')}
        </Text>
      ) : null}
      {fixed.map((f) => (
        <Text
          key={f.name}
          className={`mt-1 ${allowCard || allowCash ? 'text-xs' : 'text-sm'} ${subtextColor}`}>
          {t(f.way === 'online' ? 'reviewBooking.paidByCardFor' : 'reviewBooking.paidInCashFor', {
            service: f.name,
          })}
        </Text>
      ))}
    </View>
  );
}
