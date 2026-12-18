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
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { FosterEndOutcome } from '../../../services/adoption-listings';
import { FOSTER_CANNOT_CONTINUE_MIN, FOSTER_TEXT_MAX } from '../../../services/adoption-requests';
import { parseDateOnly } from '../../../services/date-only';
import { addWeeks, type StayActions } from '../fosterStay';

const showDate = (value: string | null | undefined) => {
  const date = parseDateOnly(value);
  return date ? formatShortDate(date) : '';
};

type ShellProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  confirmLabel: string;
  /** The confirm button's colour: the brand's, or red for a change that ends something. */
  tone?: 'brand' | 'danger';
  submitting: boolean;
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
  testID?: string;
};

/** The frame every stay dialog shares: title, subtitle, its body, Cancel and the confirm button. */
function DialogShell({
  visible,
  title,
  subtitle,
  confirmLabel,
  tone = 'brand',
  submitting,
  confirmDisabled,
  onClose,
  onConfirm,
  children,
  testID,
}: ShellProps) {
  const { t } = useLocale();
  const { hex, textColor, subtextColor, borderColor } = useThemeColors();
  const disabled = submitting || !!confirmDisabled;
  return (
    <ResponsiveModal
      visible={visible}
      onClose={onClose}
      mobilePresentation="centered"
      dialogWidth={480}
      dismissOnBackdropPress={!submitting}>
      <View testID={testID} style={{ backgroundColor: hex.card, padding: 20 }}>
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
        {children}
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
              {t('common.cancel')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            onPress={() => !disabled && onConfirm()}
            disabled={disabled}
            activeOpacity={0.7}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: tone === 'danger' ? '#EF4444' : BRAND_GREEN,
              paddingVertical: 12,
              opacity: disabled ? 0.6 : 1,
            }}>
            {submitting ? (
              <ActivityIndicator color={tone === 'danger' ? 'white' : ON_BRAND_GREEN} />
            ) : (
              <Text
                style={{ color: tone === 'danger' ? 'white' : ON_BRAND_GREEN, fontWeight: '600' }}>
                {confirmLabel}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </ResponsiveModal>
  );
}

/** A multi-line text with its label and counter, as the dialogs take a note or a reason. */
function TextArea({
  label,
  value,
  onChange,
  placeholder,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
}) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, placeholderColor } = useThemeColors();
  return (
    <View>
      <Text style={{ color: hex.text, fontSize: 14, fontWeight: '600', marginBottom: 6 }}>
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        maxLength={FOSTER_TEXT_MAX}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
        className={`${inputBg} ${inputText} ${error ? 'border border-red-500' : ''}`}
        style={{ borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 90 }}
        selectionColor={BRAND_GREEN}
      />
      <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
        {t('adoption.charCount', { n: value.length, max: FOSTER_TEXT_MAX })}
      </Text>
      {error ? (
        <Text className="text-xs text-red-500" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

type Names = { name: string; carer: string; lister: string };

/**
 * The lister extends a stay: a number of weeks (1 up to `maxWeeks`, which already holds the
 * 52-week ceiling), with the new end date it gives.
 */
export function ExtendStayDialog({
  visible,
  until,
  maxWeeks,
  names,
  submitting,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  until: string;
  maxWeeks: number;
  names: Names;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (weeks: number) => void;
}) {
  const { t, tPlural } = useLocale();
  const { hex, borderColor } = useThemeColors();
  const [weeks, setWeeks] = useState(1);

  useEffect(() => {
    if (visible) setWeeks(Math.min(4, Math.max(1, maxWeeks)));
  }, [visible, maxWeeks]);

  const step = (delta: number) => setWeeks((w) => Math.min(maxWeeks, Math.max(1, w + delta)));
  const newUntil = addWeeks(until, weeks);
  const stepButton = (delta: number, icon: 'remove' | 'add', label: string) => {
    const off = delta < 0 ? weeks <= 1 : weeks >= maxWeeks;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => step(delta)}
        className={borderColor}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          borderWidth: 1,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: off ? 0.4 : 1,
        }}>
        <Ionicons name={icon} size={20} color={hex.text} />
      </Pressable>
    );
  };

  return (
    <DialogShell
      testID="extend-stay-dialog"
      visible={visible}
      title={t('adoption.extendStayTitle')}
      subtitle={t('adoption.extendStaySubtitle', names)}
      confirmLabel={t('adoption.extendStay')}
      submitting={submitting}
      confirmDisabled={maxWeeks < 1}
      onClose={onClose}
      onConfirm={() => onConfirm(weeks)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        {stepButton(-1, 'remove', t('adoption.extendFewer'))}
        <Text
          accessibilityLiveRegion="polite"
          style={{
            color: hex.text,
            fontSize: 18,
            fontWeight: '700',
            minWidth: 110,
            textAlign: 'center',
          }}>
          {tPlural(weeks, {
            one: 'adoption.extendWeeksOne',
            few: 'adoption.extendWeeksFew',
            many: 'adoption.extendWeeks',
          })}
        </Text>
        {stepButton(1, 'add', t('adoption.extendMore'))}
      </View>
      {newUntil ? (
        <Text style={{ color: hex.text, fontSize: 14, marginTop: 12 }}>
          {t('adoption.extendNewUntil', { date: showDate(newUntil) })}
        </Text>
      ) : null}
      <Text style={{ color: hex.subtext, fontSize: 12, marginTop: 6 }}>
        {t('adoption.extendLimits')}
      </Text>
    </DialogShell>
  );
}

/**
 * The lister ends a stay: the animal came back (with "Keep the listing open", ticked at first) or,
 * where the listing allows it, the carer keeps it. An optional note the carer reads.
 */
export function EndStayDialog({
  visible,
  actions,
  names,
  submitting,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  actions: Pick<StayActions, 'keepOffered' | 'keepBlocked'>;
  names: Names;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (end: { outcome: number; relist: boolean; note: string | null }) => void;
}) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const [outcome, setOutcome] = useState<number>(FosterEndOutcome.Returned);
  const [relist, setRelist] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (visible) {
      setOutcome(FosterEndOutcome.Returned);
      setRelist(true);
      setNote('');
    }
  }, [visible]);

  const keepChoosable = actions.keepOffered && !actions.keepBlocked;
  const options = [
    { value: FosterEndOutcome.Returned as number, label: t('adoption.endReturned', names) },
    ...(keepChoosable
      ? [{ value: FosterEndOutcome.KeptByCarer as number, label: t('adoption.endKept', names) }]
      : []),
  ];
  const blockedLine = actions.keepBlocked
    ? actions.keepBlocked.reason === 'foundHold'
      ? t('adoption.endKeepFoundHold', { ...names, date: showDate(actions.keepBlocked.until) })
      : t('adoption.endKeepCarerClosed', names)
    : null;
  const returned = outcome === FosterEndOutcome.Returned;

  return (
    <DialogShell
      testID="end-stay-dialog"
      visible={visible}
      title={t('adoption.endStayTitle', names)}
      subtitle={t('adoption.endStaySubtitle', names)}
      confirmLabel={t('adoption.endStay')}
      submitting={submitting}
      onClose={onClose}
      onConfirm={() =>
        onConfirm({ outcome, relist: returned && relist, note: note.trim() || null })
      }>
      <ChoiceChips<number>
        label={t('adoption.endHowLabel')}
        options={options}
        value={outcome}
        onChange={(v) => v != null && setOutcome(v)}
      />
      {blockedLine ? (
        <Text style={{ color: hex.subtext, fontSize: 12, marginTop: -8, marginBottom: 12 }}>
          {blockedLine}
        </Text>
      ) : null}
      {returned ? (
        <View style={{ marginBottom: 12 }}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: relist }}
            aria-checked={relist}
            accessibilityLabel={t('adoption.endRelist')}
            onPress={() => setRelist((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
            <Ionicons
              name={relist ? 'checkbox' : 'square-outline'}
              size={22}
              color={relist ? BRAND_GREEN : '#9CA3AF'}
            />
            <Text style={{ marginLeft: 8, color: hex.text, fontSize: 14 }}>
              {t('adoption.endRelist')}
            </Text>
          </Pressable>
          <Text style={{ color: hex.subtext, fontSize: 12 }}>
            {t(relist ? 'adoption.endRelistOn' : 'adoption.endRelistOff', names)}
          </Text>
        </View>
      ) : (
        <Text style={{ color: hex.text, fontSize: 13, marginBottom: 12 }}>
          {t('adoption.endKeptMeans', names)}
        </Text>
      )}
      <TextArea
        label={t('adoption.endNoteLabel', names)}
        value={note}
        onChange={setNote}
        placeholder={t('adoption.endNotePlaceholder', names)}
      />
    </DialogShell>
  );
}

/** The carer says they can't keep the animal any longer, with a reason (10 to 500 characters). */
export function CannotContinueDialog({
  visible,
  names,
  submitting,
  serverError,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  names: Names;
  submitting: boolean;
  serverError?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useLocale();
  const [reason, setReason] = useState('');
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason('');
      setAttempted(false);
    }
  }, [visible]);

  const length = reason.trim().length;
  const invalid = length < FOSTER_CANNOT_CONTINUE_MIN || length > FOSTER_TEXT_MAX;
  const error = attempted && invalid ? t('adoption.cannotContinueReasonError') : serverError;

  return (
    <DialogShell
      testID="cannot-continue-dialog"
      visible={visible}
      title={t('adoption.cannotContinueTitle')}
      subtitle={t('adoption.cannotContinueSubtitle', names)}
      confirmLabel={t('adoption.cannotContinueConfirm', names)}
      tone="danger"
      submitting={submitting}
      onClose={onClose}
      onConfirm={() => {
        setAttempted(true);
        if (!invalid) onConfirm(reason.trim());
      }}>
      <TextArea
        label={t('adoption.cannotContinueReasonLabel')}
        value={reason}
        onChange={setReason}
        placeholder={t('adoption.cannotContinuePlaceholder', names)}
        error={error}
      />
    </DialogShell>
  );
}
