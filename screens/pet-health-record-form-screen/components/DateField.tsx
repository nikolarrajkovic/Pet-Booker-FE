import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DatePicker from '../../../components/shared/DatePicker';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatRecordDate } from '../../../components/health/recordFacts';
import { formatDateOnly, parseDateOnly } from '../../../services/date-only';

type Props = {
  label: string;
  /** "YYYY-MM-DD" or null. */
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
  /** Offered as "Clear" while a value is set and the field is optional. */
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
  error?: string;
  /** Under the field, when there is no error. */
  hint?: React.ReactNode;
  children?: React.ReactNode;
};

/**
 * A labelled date: a full-width button showing the date, which opens the calendar in place
 * (the pattern Add Pet's birth date uses). Values are the API's date-only strings.
 */
export default function DateField({
  label,
  value,
  onChange,
  required,
  clearable,
  minDate,
  maxDate,
  error,
  hint,
  children,
}: Props) {
  const { t } = useLocale();
  const { hex, isDarkMode } = useThemeColors();
  const [open, setOpen] = useState(false);
  const min = parseDateOnly(minDate) ?? undefined;
  const max = parseDateOnly(maxDate) ?? undefined;

  return (
    <View style={{ marginBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: hex.text }}>
          {label}
          {required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
        </Text>
        {clearable && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('health.clearDate')}: ${label}`}
            hitSlop={8}
            onPress={() => {
              onChange(null);
              setOpen(false);
            }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: hex.subtext }}>
              {t('health.clearDate')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}: ${formatRecordDate(value)}` : label}
        onPress={() => setOpen((v) => !v)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 48,
          borderRadius: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderWidth: 1,
          borderColor: error ? '#EF4444' : hex.border,
          backgroundColor: hex.inputBg,
        }}>
        <Ionicons name="calendar-outline" size={20} color={hex.subtext} />
        <Text
          style={{
            marginLeft: 10,
            flex: 1,
            fontSize: 15,
            color: value ? hex.text : hex.subtext,
          }}>
          {value ? formatRecordDate(value) : t('health.chooseDate')}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={hex.subtext} />
      </Pressable>
      {open ? (
        <DatePicker
          value={parseDateOnly(value) ?? min ?? new Date()}
          minDate={min}
          maxDate={max}
          isDarkMode={isDarkMode}
          onChange={(date) => {
            onChange(date ? formatDateOnly(date) : null);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
      {children}
      {error ? (
        <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{error}</Text>
      ) : hint ? (
        <View style={{ marginTop: 6 }}>{hint}</View>
      ) : null}
    </View>
  );
}
