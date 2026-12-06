import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';

export const DECLINE_REASON_MIN = 10;
export const DECLINE_REASON_MAX = 1000;

type Props = {
  visible: boolean;
  /** Ticks "Take down" and disables it: a needs-changes decline would be refused. */
  mustTakeDown: boolean;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string, takeDown: boolean) => void;
};

/**
 * Declining an adoption listing (backend `docs/community/adoption-frontend.md` §6.3.7): a reason
 * the lister reads (10–1000), and "Take down", off by default, which closes the listing and its
 * open requests for good. Used by the admin queue and the listing's admin panel.
 */
export default function DeclineListingDialog({
  visible,
  mustTakeDown: forced,
  submitting,
  onClose,
  onConfirm,
}: Props) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, textColor, subtextColor, borderColor, placeholderColor } =
    useThemeColors();
  const [reason, setReason] = useState('');
  const [takeDown, setTakeDown] = useState(false);
  const [attempted, setAttempted] = useState(false);

  // Each opening starts clean.
  useEffect(() => {
    if (visible) {
      setReason('');
      setTakeDown(false);
      setAttempted(false);
    }
  }, [visible]);

  const effectiveTakeDown = forced || takeDown;
  const trimmed = reason.trim();
  const tooShort = trimmed.length < DECLINE_REASON_MIN;
  const confirm = () => {
    setAttempted(true);
    if (tooShort || submitting) return;
    onConfirm(trimmed, effectiveTakeDown);
  };

  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={520}
      dismissOnBackdropPress={!submitting}>
      <View style={{ backgroundColor: hex.card, padding: 20 }}>
        <Text
          accessibilityRole="header"
          style={{ color: hex.text, fontSize: 18, fontWeight: '700', marginBottom: 4 }}>
          {t('admin.declineListingTitle')}
        </Text>
        <Text className={subtextColor} style={{ fontSize: 13, marginBottom: 16 }}>
          {effectiveTakeDown
            ? t('admin.declineListingTakeDownSubtitle')
            : t('admin.declineListingSubtitle')}
        </Text>
        <Text style={{ color: hex.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>
          {t('admin.declineListingReason')}
          <Text style={{ color: '#EF4444' }}> *</Text>
        </Text>
        <TextInput
          accessibilityLabel={t('admin.declineListingReason')}
          value={reason}
          onChangeText={setReason}
          maxLength={DECLINE_REASON_MAX}
          placeholder={t('admin.declineListingPlaceholder')}
          placeholderTextColor={placeholderColor}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          className={`${inputBg} ${inputText}`}
          style={{
            borderRadius: 12,
            paddingHorizontal: 16,
            paddingVertical: 12,
            minHeight: 90,
            borderWidth: attempted && tooShort ? 1 : 0,
            borderColor: '#EF4444',
          }}
          selectionColor={BRAND_GREEN}
        />
        {attempted && tooShort ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: '#EF4444', fontSize: 12, marginTop: 4 }}>
            {t('admin.declineListingTooShort')}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: effectiveTakeDown, disabled: forced }}
          aria-checked={effectiveTakeDown}
          accessibilityLabel={t('admin.takeDownLabel')}
          disabled={forced}
          onPress={() => setTakeDown((v) => !v)}
          style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 16, minHeight: 44 }}>
          <Ionicons
            name={effectiveTakeDown ? 'checkbox' : 'square-outline'}
            size={22}
            color={effectiveTakeDown ? '#EF4444' : '#9CA3AF'}
            style={{ opacity: forced ? 0.6 : 1 }}
          />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text className={textColor} style={{ fontSize: 14, fontWeight: '600' }}>
              {t('admin.takeDownLabel')}
            </Text>
            <Text className={subtextColor} style={{ fontSize: 12, marginTop: 2 }}>
              {t('admin.takeDownHint')}
            </Text>
          </View>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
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
              {t('admin.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={confirm}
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
              <Text style={{ color: 'white', fontWeight: '600' }}>
                {effectiveTakeDown ? t('admin.takeDown') : t('admin.decline')}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
