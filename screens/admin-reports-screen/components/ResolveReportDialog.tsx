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
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import { ContentReportResolution } from '../../../services/content-reports';
import type { ReportItem, ReportTargetKind } from '../reportToItem';

export type ResolveInput = {
  resolution: number;
  reason: string | null;
  note: string | null;
  keepEvidence?: boolean;
};

const HINT: Record<'hide' | 'delete', Record<ReportTargetKind, TranslationKey>> = {
  hide: {
    topic: 'admin.reportHideHintPost',
    reply: 'admin.reportHideHintPost',
    listing: 'admin.reportHideHintListing',
    request: 'admin.reportHideHintRequest',
  },
  delete: {
    topic: 'admin.reportDeleteHintPost',
    reply: 'admin.reportDeleteHintPost',
    listing: 'admin.reportDeleteHintListing',
    request: 'admin.reportDeleteHintRequest',
  },
};

/**
 * Deciding a report case (backend `docs/community/forum.md` §6.3): Hide, Delete or No further
 * action, each with what it does for this kind of content. Hide and Delete need a reason of at
 * least 10 characters, which the author reads; Delete can keep the photos as evidence (ticked
 * when the case has an animal-cruelty report). Content already deleted can only be dismissed.
 */
export default function ResolveReportDialog({
  item,
  submitting,
  onClose,
  onConfirm,
}: {
  item: ReportItem | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (input: ResolveInput) => void;
}) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, textColor, subtextColor, borderColor, placeholderColor } =
    useThemeColors();
  const [resolution, setResolution] = useState<number>(ContentReportResolution.HideContent);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [keepEvidence, setKeepEvidence] = useState(false);
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    if (!item) return;
    setResolution(
      item.isDeleted ? ContentReportResolution.NoFurtherAction : ContentReportResolution.HideContent
    );
    setReason('');
    setNote('');
    setKeepEvidence(item.hasCruelty);
    setAttempted(false);
  }, [item]);

  const needsReason = resolution !== ContentReportResolution.NoFurtherAction;
  const tooShort = needsReason && reason.trim().length < 10;
  const options = item?.isDeleted
    ? [ContentReportResolution.NoFurtherAction]
    : [
        ContentReportResolution.HideContent,
        ContentReportResolution.DeleteContent,
        ContentReportResolution.NoFurtherAction,
      ];
  const labelOf = (r: number) =>
    r === ContentReportResolution.HideContent
      ? t('admin.reportActionHide')
      : r === ContentReportResolution.DeleteContent
        ? t('admin.reportActionDelete')
        : t('admin.reportActionNone');
  const hintOf = (r: number) =>
    !item
      ? ''
      : r === ContentReportResolution.HideContent
        ? t(HINT.hide[item.kind])
        : r === ContentReportResolution.DeleteContent
          ? t(HINT.delete[item.kind])
          : t('admin.reportActionNoneHint');

  const confirm = () => {
    setAttempted(true);
    if (tooShort || submitting) return;
    onConfirm({
      resolution,
      reason: needsReason ? reason.trim() : null,
      note: note.trim() || null,
      keepEvidence: resolution === ContentReportResolution.DeleteContent ? keepEvidence : undefined,
    });
  };

  const input = (value: string, set: (v: string) => void, label: string, max: number) => (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={set}
      maxLength={max}
      multiline
      numberOfLines={2}
      textAlignVertical="top"
      placeholderTextColor={placeholderColor}
      className={`${inputBg} ${inputText}`}
      style={{ borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 64 }}
      selectionColor={BRAND_GREEN}
    />
  );

  return (
    <ResponsiveModal
      visible={item !== null}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={520}
      dismissOnBackdropPress={!submitting}>
      <View style={{ backgroundColor: hex.card, padding: 20 }}>
        <Text
          accessibilityRole="header"
          style={{ color: hex.text, fontSize: 18, fontWeight: '700', marginBottom: 4 }}>
          {t('admin.reportResolveTitle')}
        </Text>
        <Text className={`mb-3 text-sm ${subtextColor}`} numberOfLines={2}>
          {item ? `${item.kindLabel} · ${item.title}` : ''}
        </Text>
        {item?.isDeleted ? (
          <Text className={`mb-3 text-sm ${textColor}`}>{t('admin.reportDeletedContent')}</Text>
        ) : null}
        <View accessibilityRole="radiogroup" style={{ gap: 6 }}>
          {options.map((r) => {
            const chosen = resolution === r;
            return (
              <Pressable
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                aria-checked={chosen}
                onPress={() => setResolution(r)}
                className={borderColor}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: chosen ? 2 : 1,
                  borderColor: chosen ? BRAND_GREEN : undefined,
                }}>
                <Ionicons
                  name={chosen ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={chosen ? BRAND_GREEN : '#9CA3AF'}
                />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text className={`text-sm font-semibold ${textColor}`}>{labelOf(r)}</Text>
                  <Text className={`text-xs ${subtextColor}`}>{hintOf(r)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {needsReason ? (
          <View style={{ marginTop: 12 }}>
            <Text className={`mb-1 text-sm font-semibold ${textColor}`}>
              {t('admin.reportReasonForAuthor')}
              <Text style={{ color: '#EF4444' }}> *</Text>
            </Text>
            {input(reason, setReason, t('admin.reportReasonForAuthor'), 1000)}
            {attempted && tooShort ? (
              <Text style={{ color: '#EF4444', fontSize: 12, marginTop: 4 }}>
                {t('admin.reportReasonTooShort')}
              </Text>
            ) : null}
          </View>
        ) : null}
        {resolution === ContentReportResolution.DeleteContent ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: keepEvidence }}
            aria-checked={keepEvidence}
            accessibilityLabel={t('admin.reportKeepEvidence')}
            onPress={() => setKeepEvidence((v) => !v)}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              marginTop: 12,
              minHeight: 40,
            }}>
            <Ionicons
              name={keepEvidence ? 'checkbox' : 'square-outline'}
              size={22}
              color={keepEvidence ? BRAND_GREEN : '#9CA3AF'}
            />
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text className={`text-sm font-semibold ${textColor}`}>
                {t('admin.reportKeepEvidence')}
              </Text>
              <Text className={`text-xs ${subtextColor}`}>{t('admin.reportKeepEvidenceHint')}</Text>
            </View>
          </Pressable>
        ) : null}
        <View style={{ marginTop: 12 }}>
          <Text className={`mb-1 text-sm font-semibold ${textColor}`}>{t('admin.reportNote')}</Text>
          {input(note, setNote, t('admin.reportNote'), 1000)}
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={onClose}
            disabled={submitting}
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
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: needsReason ? '#EF4444' : BRAND_GREEN,
              paddingVertical: 12,
              opacity: submitting ? 0.6 : 1,
            }}>
            {submitting ? (
              <ActivityIndicator color={needsReason ? 'white' : ON_BRAND_GREEN} />
            ) : (
              <Text style={{ color: needsReason ? 'white' : ON_BRAND_GREEN, fontWeight: '600' }}>
                {labelOf(resolution)}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}
