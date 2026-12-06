import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';

type Props = {
  /** Called with whole years and months; the form turns them into an estimated birth date. */
  onApply: (years: number, months: number) => void;
  disabled?: boolean;
};

/** "Don't know the date? Enter an approximate age": years and months, side by side. */
export default function ApproximateAgeHelper({ onApply, disabled }: Props) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, borderColor } = useThemeColors();
  const [years, setYears] = useState('');
  const [months, setMonths] = useState('');
  const n = (v: string) => Math.max(0, Math.min(99, parseInt(v, 10) || 0));
  const field = (label: string, value: string, set: (v: string) => void) => (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 12, color: hex.subtext, marginBottom: 4 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        editable={!disabled}
        onChangeText={(v) => set(v.replace(/[^\d]/g, '').slice(0, 2))}
        keyboardType="number-pad"
        inputMode="numeric"
        className={`${inputBg} rounded-xl border px-3 py-2 ${inputText} ${borderColor}`}
      />
    </View>
  );
  return (
    <View style={{ marginTop: 8, marginBottom: 12 }}>
      <Text style={{ fontSize: 13, color: hex.text, marginBottom: 6 }}>
        {t('adoption.ageHelper')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        {field(t('adoption.ageHelperYears'), years, setYears)}
        {field(t('adoption.ageHelperMonths'), months, setMonths)}
        <Button
          text={t('adoption.ageHelperApply')}
          variant="outline"
          disabled={disabled || (!years && !months)}
          onPress={() => onApply(n(years), n(months))}
        />
      </View>
    </View>
  );
}
