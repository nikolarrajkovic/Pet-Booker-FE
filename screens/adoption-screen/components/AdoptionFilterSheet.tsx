import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { useBottomInset, useTopInset } from '../../../hooks/useSafeAreaSpacing';
import AdoptionFilters from './AdoptionFilters';
import {
  EMPTY_ADOPTION_FILTERS,
  type AdoptionFilterValues,
  type AdoptionListTab,
} from '../adoptionFilters';

type Props = {
  visible: boolean;
  value: AdoptionFilterValues;
  tab?: AdoptionListTab;
  onApply: (next: AdoptionFilterValues) => void;
  onClose: () => void;
};

/**
 * The phone's filters (B20): a full-screen sheet holding a draft, so the list asks the server once,
 * on "Show results", rather than at every tap.
 */
export default function AdoptionFilterSheet({ visible, value, tab, onApply, onClose }: Props) {
  const { t } = useLocale();
  const { cardBg, textColor, borderColor, isDarkMode } = useThemeColors();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const [draft, setDraft] = useState<AdoptionFilterValues>(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  return (
    <ResponsiveModal visible={visible} onClose={onClose} mobilePresentation="fullScreen">
      <View
        className={`flex-row items-center justify-between border-b px-4 py-4 ${borderColor} ${cardBg}`}
        style={{ paddingTop: topInset + 16 }}>
        <Text className={`text-xl font-bold ${textColor}`} accessibilityRole="header">
          {t('adoption.filters')}
        </Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          hitSlop={8}
          className="h-9 w-9 items-center justify-center rounded-full">
          <Ionicons name="close" size={24} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
        </TouchableOpacity>
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16 }}>
        <AdoptionFilters value={draft} onChange={setDraft} tab={tab} />
      </ScrollView>
      <View
        className={`flex-row gap-3 border-t px-4 pt-3 ${borderColor} ${cardBg}`}
        style={{ paddingBottom: 12 + bottomInset }}>
        <View style={{ flex: 1 }}>
          <Button
            text={t('adoption.clearFilters')}
            variant="outline"
            onPress={() => setDraft(EMPTY_ADOPTION_FILTERS)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button text={t('adoption.apply')} onPress={() => onApply(draft)} />
        </View>
      </View>
    </ResponsiveModal>
  );
}
