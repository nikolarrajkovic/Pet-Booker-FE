import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';

export const OPTIONAL_REASON_MAX = 500;

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  placeholder?: string;
  confirmLabel: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string | null) => void;
};

/**
 * Decline or release an adoption request (backend `docs/community/adoption-frontend.md` §6.4): an
 * optional reason, up to 500 characters, that the requester reads.
 */
export default function OptionalReasonDialog({
  visible,
  title,
  subtitle,
  placeholder,
  confirmLabel,
  submitting,
  onClose,
  onConfirm,
}: Props) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, textColor, subtextColor, borderColor, placeholderColor } =
    useThemeColors();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (visible) setReason('');
  }, [visible]);

  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={480}
      dismissOnBackdropPress={!submitting}>
      <View style={{ backgroundColor: hex.card, padding: 20 }}>
        <Text
          accessibilityRole="header"
          style={{ color: hex.text, fontSize: 18, fontWeight: '700', marginBottom: 4 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text className={subtextColor} style={{ fontSize: 13, marginBottom: 16 }}>
            {subtitle}
          </Text>
        ) : null}
        <Text style={{ color: hex.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>
          {t('adoption.reasonLabel')}
        </Text>
        <TextInput
          accessibilityLabel={t('adoption.reasonLabel')}
          value={reason}
          onChangeText={setReason}
          maxLength={OPTIONAL_REASON_MAX}
          placeholder={placeholder}
          placeholderTextColor={placeholderColor}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          className={`${inputBg} ${inputText}`}
          style={{ borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 90 }}
          selectionColor={BRAND_GREEN}
        />
        <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
          {t('adoption.charCount', { n: reason.length, max: OPTIONAL_REASON_MAX })}
        </Text>

        <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            disabled={submitting}
            activeOpacity={0.7}
            className={borderColor}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              borderWidth: 1,
              paddingVertical: 12,
            }}>
            <Text className={textColor} style={{ fontWeight: '600' }}>
              {t('common.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => !submitting && onConfirm(reason.trim() || null)}
            disabled={submitting}
            activeOpacity={0.7}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: '#EF4444',
              paddingVertical: 12,
              opacity: submitting ? 0.6 : 1,
            }}>
            {submitting ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={{ color: 'white', fontWeight: '600' }}>{confirmLabel}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
