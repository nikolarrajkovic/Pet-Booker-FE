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
import ResponsiveModal from '../shared/ResponsiveModal';
import FormIssues from '../shared/FormIssues';
import { useLocale } from '../../context/LocaleContext';
import { useToast } from '../../context/ToastContext';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { getErrorMessage } from '../../services/http';
import {
  CONTENT_REPORT_REASONS,
  ContentReportReason,
  REPORT_DETAILS_MAX,
  reportContent,
  type CommunityContentTypeValue,
  type ContentReportReasonValue,
} from '../../services/content-reports';

type Props = {
  visible: boolean;
  onClose: () => void;
  targetType: CommunityContentTypeValue;
  targetId: number;
  /** Defaults to "Report this post"; adoption passes "Report this listing" or "Report {name}". */
  title?: string;
};

/**
 * Reporting a post, a listing or a request (backend `docs/community/forum.md` §6.4): a reason, the
 * details (required for "Something else"), and the reassurances: the member isn't told who
 * reported them, and a cruelty report also belongs with the authorities.
 */
export default function ReportContentDialog({
  visible,
  onClose,
  targetType,
  targetId,
  title,
}: Props) {
  const { t, tEnum } = useLocale();
  const { showSuccess, showError } = useToast();
  const { hex, inputBg, inputText, textColor, subtextColor, borderColor, placeholderColor } =
    useThemeColors();
  const [reason, setReason] = useState<ContentReportReasonValue | null>(null);
  const [details, setDetails] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason(null);
      setDetails('');
      setAttempted(false);
    }
  }, [visible]);

  const issues: string[] = [];
  if (reason == null) issues.push(t('community.reportReason'));
  else if (reason === ContentReportReason.Other && !details.trim())
    issues.push(t('community.reportDetailsRequired'));

  const send = async () => {
    setAttempted(true);
    if (issues.length > 0 || reason == null || sending) return;
    setSending(true);
    try {
      await reportContent({ targetType, targetId, reason, details });
      showSuccess(t('community.reportSent'));
      onClose();
    } catch (e) {
      showError(getErrorMessage(e, t('community.reportFailed')));
    } finally {
      setSending(false);
    }
  };

  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={480}
      dismissOnBackdropPress={!sending}>
      <View style={{ backgroundColor: hex.card, padding: 20 }}>
        <Text
          accessibilityRole="header"
          style={{ color: hex.text, fontSize: 18, fontWeight: '700', marginBottom: 12 }}>
          {title ?? t('community.reportTitle')}
        </Text>
        <Text className={`mb-2 text-sm font-semibold ${textColor}`}>
          {t('community.reportReason')}
          <Text style={{ color: '#EF4444' }}> *</Text>
        </Text>
        <View accessibilityRole="radiogroup">
          {CONTENT_REPORT_REASONS.map((value) => {
            const chosen = reason === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                aria-checked={chosen}
                onPress={() => setReason(value)}
                style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
                <Ionicons
                  name={chosen ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={chosen ? BRAND_GREEN : '#9CA3AF'}
                />
                <Text className={`ml-2 text-sm ${textColor}`}>
                  {tEnum('contentReportReason', value, '')}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {reason === ContentReportReason.AnimalCruelty ? (
          <View style={{ backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, marginTop: 8 }}>
            <Text style={{ color: '#92400E', fontSize: 13 }}>{t('community.reportCruelty')}</Text>
          </View>
        ) : null}
        <Text className={`mb-2 mt-4 text-sm font-semibold ${textColor}`}>
          {t('community.reportDetails')}
          {reason === ContentReportReason.Other ? (
            <Text style={{ color: '#EF4444' }}> *</Text>
          ) : null}
        </Text>
        <TextInput
          accessibilityLabel={t('community.reportDetails')}
          value={details}
          onChangeText={setDetails}
          maxLength={REPORT_DETAILS_MAX}
          placeholder={t('community.reportDetailsPlaceholder')}
          placeholderTextColor={placeholderColor}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          className={`${inputBg} ${inputText}`}
          style={{ borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 80 }}
          selectionColor={BRAND_GREEN}
        />
        <Text className={`mt-2 text-xs ${subtextColor}`}>{t('community.reportAnonymous')}</Text>
        {attempted ? <FormIssues compact issues={issues} className="mt-3" /> : null}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            disabled={sending}
            className={borderColor}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              borderWidth: 1,
              paddingVertical: 12,
            }}>
            <Text className={textColor} style={{ fontWeight: '600' }}>
              {t('community.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={send}
            disabled={sending}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: '#EF4444',
              paddingVertical: 12,
              opacity: sending ? 0.6 : 1,
            }}>
            {sending ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={{ color: 'white', fontWeight: '600' }}>{t('community.reportSend')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
