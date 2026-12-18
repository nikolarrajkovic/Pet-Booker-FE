import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import DatePicker from '../../../components/shared/DatePicker';
import LoadMoreFooter from '../../../components/shared/LoadMoreFooter';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { useBottomInset } from '../../../hooks/useSafeAreaSpacing';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { showAlert } from '../../../services/alert';
import { BASE_CURRENCY, formatMoney } from '../../../services/currency';
import { formatDateOnly, parseDateOnly } from '../../../services/date-only';
import { getErrorMessage } from '../../../services/http';
import {
  GIVING_NOTE_MAX_LENGTH,
  GIVING_ORGANISATION_MAX_LENGTH,
  GIVING_PURPOSES,
  createCommunityGivingEntry,
  deleteCommunityGivingEntry,
  getCommunityGivingEntriesPage,
  updateCommunityGivingEntry,
  type CommunityGivingEntryDto,
} from '../../../services/community-giving';
import { formatPercent } from '../../community-giving-screen/givingFormat';
import { useCommunityGiving } from '../../community-giving-screen/useCommunityGiving';
import {
  EMPTY_GIVING_FORM,
  givingFormFromEntry,
  toGivingWrite,
  validateGivingEntry,
  type GivingEntryFormValues,
  type GivingFormErrors,
} from '../givingEntryForm';

const showDay = (day: string | null | undefined) => {
  const date = parseDateOnly(day);
  return date ? formatShortDate(date) : '';
};

/**
 * The giving ledger (`/admin/giving`, admins; FE-G1, backend `docs/community/fostering.md` §4):
 * one row per gift PetBooker really made, recorded once it is made. The form records a gift or
 * corrects one; each row can be edited or removed (soft on the server). Above them, whether the
 * pledge is shown to members: the server's switch, which the owner turns on with a percentage.
 * Amounts are in RSD, as stored; the public page shows them in each reader's currency.
 */
export default function AdminGivingScreen() {
  const { goUp } = useAppNavigation();
  const { t, tEnum } = useLocale();
  const { showError, showSuccess } = useToast();
  const { hex, isDarkMode, inputBg, inputText, placeholderColor } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const bottomInset = useBottomInset();
  const today = formatDateOnly(new Date());

  const { data: publicRead } = useCommunityGiving();
  const fetchPage = useCallback((page: number) => getCommunityGivingEntriesPage(page), []);
  const ledger = usePagedList<CommunityGivingEntryDto>(fetchPage, {
    resource: 'community-giving-entries',
    errorFallback: t('giving.loadFailed'),
  });

  const [values, setValues] = useState<GivingEntryFormValues>(EMPTY_GIVING_FORM);
  const [errors, setErrors] = useState<GivingFormErrors>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof GivingEntryFormValues>(key: K, value: GivingEntryFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const reset = () => {
    setValues(EMPTY_GIVING_FORM);
    setErrors({});
    setEditingId(null);
    setPicker(false);
  };

  const submit = async () => {
    const found = validateGivingEntry(values, today);
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setSaving(true);
    try {
      const body = toGivingWrite(values);
      if (editingId != null) {
        const saved = await updateCommunityGivingEntry(editingId, body);
        ledger.setItems((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
        showSuccess(t('giving.saved'));
      } else {
        await createCommunityGivingEntry(body);
        ledger.reload();
        showSuccess(t('giving.added'));
      }
      reset();
    } catch (error) {
      showError(getErrorMessage(error, t('giving.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const remove = (entry: CommunityGivingEntryDto) =>
    showAlert(t('giving.removeTitle'), t('giving.removeMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('giving.remove'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCommunityGivingEntry(entry.id);
            ledger.setItems((rows) => rows.filter((row) => row.id !== entry.id));
            if (editingId === entry.id) reset();
            showSuccess(t('giving.removed'));
          } catch (error) {
            showError(getErrorMessage(error, t('giving.saveFailed')));
          }
        },
      },
    ]);

  const edit = (entry: CommunityGivingEntryDto) => {
    setValues(givingFormFromEntry(entry));
    setErrors({});
    setEditingId(entry.id);
    setPicker(false);
  };

  const card = {
    backgroundColor: hex.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: hex.border,
  } as const;
  const label = (text: string) => (
    <Text
      style={{ color: hex.text, fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 }}>
      {text}
    </Text>
  );
  const fieldError = (key: keyof GivingEntryFormValues) =>
    errors[key] ? (
      <Text style={{ color: '#DC2626', fontSize: 12, marginTop: 4 }}>{t(errors[key]!)}</Text>
    ) : null;
  const input = (
    key: 'organisationName' | 'amount' | 'note',
    name: string,
    testID: string,
    extra: Partial<React.ComponentProps<typeof TextInput>> = {}
  ) => (
    <TextInput
      accessibilityLabel={name}
      testID={testID}
      value={values[key]}
      onChangeText={(text) => set(key, text)}
      placeholderTextColor={placeholderColor}
      className={`${inputBg} ${inputText} rounded-xl border px-3 py-3`}
      style={{ borderColor: errors[key] ? '#DC2626' : hex.border, fontSize: 14 }}
      {...extra}
    />
  );

  const pledgeLine = publicRead?.shown
    ? t('giving.adminShown', { percent: formatPercent(publicRead.percentOfRevenue) })
    : t('giving.adminHidden');

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      onBackPress={() => goUp('AdminDashboard')}
      headerTitle={t('giving.adminTitle')}>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 16,
          paddingBottom: 32 + (isWebLayout ? 0 : bottomInset),
        }}>
        <View style={{ maxWidth: 720, width: '100%' }}>
          <View style={card}>
            <Text style={{ color: hex.subtext, fontSize: 13, marginBottom: 10 }}>
              {t('giving.adminIntro')}
            </Text>
            <View
              testID="giving-pledge-state"
              style={{
                flexDirection: 'row',
                padding: 12,
                borderRadius: 12,
                backgroundColor: publicRead?.shown ? '#ECFDF5' : '#FEF3C7',
              }}>
              <Ionicons
                name={publicRead?.shown ? 'eye-outline' : 'eye-off-outline'}
                size={18}
                color={publicRead?.shown ? '#065F46' : '#92400E'}
              />
              <Text
                style={{
                  flex: 1,
                  marginLeft: 8,
                  fontSize: 13,
                  color: publicRead?.shown ? '#065F46' : '#92400E',
                }}>
                {pledgeLine}
              </Text>
            </View>
          </View>

          <View style={card} testID="giving-form">
            <Text style={{ color: hex.text, fontSize: 15, fontWeight: '700' }}>
              {editingId != null ? t('giving.editTitle') : t('giving.addTitle')}
            </Text>

            {label(t('giving.givenOn'))}
            <TouchableOpacity
              testID="giving-day"
              accessibilityRole="button"
              onPress={() => setPicker((open) => !open)}
              className={`${inputBg} flex-row items-center rounded-xl border px-3 py-3`}
              style={{ borderColor: errors.givenOn ? '#DC2626' : hex.border }}>
              <Ionicons name="calendar-outline" size={16} color={hex.subtext} />
              <Text
                style={{
                  marginLeft: 8,
                  color: values.givenOn ? hex.text : hex.subtext,
                  fontSize: 14,
                }}>
                {values.givenOn ? showDay(values.givenOn) : t('giving.pickDay')}
              </Text>
            </TouchableOpacity>
            {picker ? (
              <View style={{ marginTop: 10 }}>
                <DatePicker
                  value={parseDateOnly(values.givenOn) ?? new Date()}
                  maxDate={new Date()}
                  isDarkMode={isDarkMode}
                  onChange={(date) => {
                    set('givenOn', date ? formatDateOnly(date) : null);
                    setPicker(false);
                  }}
                  onClose={() => setPicker(false)}
                />
              </View>
            ) : null}
            {fieldError('givenOn')}

            {label(t('giving.organisation'))}
            {input('organisationName', t('giving.organisation'), 'giving-organisation', {
              maxLength: GIVING_ORGANISATION_MAX_LENGTH,
              placeholder: t('giving.organisationPlaceholder'),
            })}
            {fieldError('organisationName')}

            {label(t('giving.amount'))}
            {input('amount', t('giving.amount'), 'giving-amount', {
              keyboardType: 'decimal-pad',
              placeholder: '0',
            })}
            {fieldError('amount')}

            {label(t('giving.purpose'))}
            <ChoiceChips
              options={GIVING_PURPOSES.map((value) => ({
                value,
                label: tEnum('communityGivingPurpose', value, ''),
              }))}
              value={values.purpose}
              onChange={(value) => set('purpose', value)}
              error={errors.purpose ? t(errors.purpose) : undefined}
            />

            {label(t('giving.note'))}
            {input('note', t('giving.note'), 'giving-note', {
              maxLength: GIVING_NOTE_MAX_LENGTH,
              placeholder: t('giving.notePlaceholder'),
              multiline: true,
            })}
            {fieldError('note')}

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <TouchableOpacity
                testID="giving-submit"
                accessibilityRole="button"
                disabled={saving}
                onPress={submit}
                className="flex-1 items-center rounded-xl py-3"
                style={{ backgroundColor: BRAND_GREEN, opacity: saving ? 0.5 : 1 }}>
                {saving ? (
                  <ActivityIndicator color={ON_BRAND_GREEN} />
                ) : (
                  <Text className="font-semibold text-brand-900">
                    {editingId != null ? t('giving.save') : t('giving.add')}
                  </Text>
                )}
              </TouchableOpacity>
              {editingId != null ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={reset}
                  className="items-center justify-center rounded-xl border px-4 py-3"
                  style={{ borderColor: hex.border }}>
                  <Text style={{ color: hex.text, fontWeight: '600' }}>
                    {t('giving.cancelEdit')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <Text style={{ color: hex.text, fontSize: 15, fontWeight: '700', marginBottom: 10 }}>
            {t('giving.ledger')}
          </Text>
          {ledger.isLoading ? (
            <ActivityIndicator color={BRAND_GREEN} style={{ alignSelf: 'flex-start' }} />
          ) : ledger.error ? (
            <Text style={{ color: '#DC2626', fontSize: 13 }}>{ledger.error}</Text>
          ) : ledger.items.length === 0 ? (
            <Text style={{ color: hex.subtext, fontSize: 13 }}>{t('giving.empty')}</Text>
          ) : (
            <>
              {ledger.items.map((entry) => (
                <View key={entry.id} style={card} testID={`giving-row-${entry.id}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: hex.text, fontSize: 14, fontWeight: '700' }}>
                        {entry.organisationName}
                      </Text>
                      <Text style={{ color: hex.subtext, fontSize: 12, marginTop: 2 }}>
                        {[
                          showDay(entry.givenOn),
                          tEnum('communityGivingPurpose', entry.purpose, ''),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {entry.note ? (
                        <Text style={{ color: hex.text, fontSize: 13, marginTop: 4 }}>
                          {entry.note}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: hex.text, fontSize: 14, fontWeight: '700' }}>
                      {formatMoney(entry.amountRsd, BASE_CURRENCY)}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'flex-end',
                      gap: 16,
                      marginTop: 8,
                    }}>
                    <TouchableOpacity accessibilityRole="button" onPress={() => edit(entry)}>
                      <Text style={{ color: hex.link, fontSize: 13, fontWeight: '600' }}>
                        {t('giving.edit')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" onPress={() => remove(entry)}>
                      <Text style={{ color: '#DC2626', fontSize: 13, fontWeight: '600' }}>
                        {t('giving.remove')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              <LoadMoreFooter
                loaded={ledger.items.length}
                total={ledger.totalItems}
                hasMore={ledger.hasMore}
                isLoadingMore={ledger.isLoadingMore}
                onLoadMore={ledger.loadMore}
              />
            </>
          )}
        </View>
      </ScrollView>
    </ScreenLayout>
  );
}
