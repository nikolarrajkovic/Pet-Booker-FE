import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { recordIcon } from '../../../components/health/recordIcon';
import { PET_HEALTH_RECORD_TYPE_ORDER } from '../../../services/pet-health-records';

type Props = {
  value: number | null;
  onChange: (type: number) => void;
  error?: string;
};

/**
 * "What kind of record?" as a grid of tiles (2 per row on the phone, 4 on the web). Once a kind is
 * chosen, or when editing, it folds into one line, "Type: Vaccination · Change", so the form below
 * starts where the user's eye already is.
 */
export default function RecordTypePicker({ value, onChange, error }: Props) {
  const { t, tEnum } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const [open, setOpen] = useState(value == null);
  const label = (type: number) => tEnum('petHealthRecordType', type, '');

  if (!open && value != null) {
    return (
      <View style={{ marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={recordIcon(value)} size={20} color={BRAND_GREEN} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: hex.text }}>
          {t('health.typeLabel', { type: label(value) })}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(true)}
          hitSlop={8}
          style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: BRAND_GREEN }}>
            {t('health.changeType')}
          </Text>
        </Pressable>
      </View>
    );
  }

  const columns = isWebLayout ? 4 : 2;
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
        {t('health.chooseType')} <Text style={{ color: '#EF4444' }}>*</Text>
      </Text>
      <View
        accessibilityRole="radiogroup"
        style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
        {PET_HEALTH_RECORD_TYPE_ORDER.map((type) => {
          const selected = type === value;
          return (
            <View key={type} style={{ width: `${100 / columns}%`, padding: 4 }}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => {
                  onChange(type);
                  setOpen(false);
                }}
                style={({ hovered }: any) => ({
                  minHeight: 64,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 10,
                  borderRadius: 12,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? BRAND_GREEN : error ? '#EF4444' : hex.border,
                  backgroundColor: selected
                    ? isDarkMode
                      ? '#123326'
                      : '#E6FAF0'
                    : hovered
                      ? hex.inputBg
                      : hex.card,
                })}>
                <Ionicons
                  name={recordIcon(type)}
                  size={20}
                  color={selected ? BRAND_GREEN : hex.subtext}
                />
                <Text numberOfLines={2} style={{ flex: 1, fontSize: 13, color: hex.text }}>
                  {label(type)}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {error ? <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{error}</Text> : null}
    </View>
  );
}
