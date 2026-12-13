import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';

type Props = {
  /** "Add a listing — it's free"; absent for a business login, which sees why instead. */
  onAdd?: () => void;
  businessLogin?: boolean;
  /** The Foster tab: a temporary home, worded as such (FE-FO1). */
  foster?: boolean;
};

/** The phone list's opening card: adoption is always free, and the way to list an animal. */
export default function AdoptionIntroCard({ onAdd, businessLogin, foster }: Props) {
  const { t } = useLocale();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  return (
    <View className={`mb-3 rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
      <View className="flex-row items-start">
        <Ionicons name={foster ? 'time-outline' : 'heart-outline'} size={22} color={BRAND_GREEN} />
        <Text className={`ml-2 flex-1 text-sm leading-5 ${textColor}`}>
          {foster ? t('adoption.fosterIntro') : t('adoption.freeNotice')}
        </Text>
      </View>
      {businessLogin ? (
        <Text className={`mt-3 text-sm ${subtextColor}`}>{t('adoption.blockProviderProfile')}</Text>
      ) : onAdd ? (
        <View className="mt-3">
          <Button
            text={foster ? t('adoption.addFosterListing') : t('adoption.addListingFree')}
            variant="outline"
            onPress={onAdd}
          />
        </View>
      ) : null}
    </View>
  );
}
