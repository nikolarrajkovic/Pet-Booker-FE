import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import FormIssues from '../../../components/shared/FormIssues';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import {
  diagnosisLabelKey,
  endsOnLabelKey,
  productLabelKey,
  titleLabelKey,
} from '../../../components/health/recordFacts';
import { useAuth } from '../../../context/AuthContext';
import { useEnums } from '../../../context/EnumsContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useFormChain, type FieldSpec } from '../../../hooks/useFormChain';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import { decimalInput } from '../../../services/decimal-input';
import { getErrorMessage } from '../../../services/http';
import {
  HEALTH_TEXT_MAX,
  PetHealthRecordType,
  createPetHealthRecord,
  daysUntil,
  fieldsFor,
  getPetHealthRecord,
  toRecordBody,
  toRecordInput,
  updatePetHealthRecord,
  uploadAttachments,
  type HealthRecordField,
  type PetHealthRecordDto,
  type PetHealthRecordInput,
} from '../../../services/pet-health-records';
import { useHealthOverview } from '../../health-records-screen/useHealthOverview';
import RecordTypePicker from '../components/RecordTypePicker';
import DateField from '../components/DateField';
import FollowUpPicker from '../components/FollowUpPicker';
import AttachmentPicker from '../components/AttachmentPicker';
import { addToDateOnly, todayDateOnly } from '../healthDates';
import {
  EARLIEST_RECORD_DATE,
  validateHealthRecord,
  type HealthFormField,
} from '../healthRecordValidation';

type TextKey =
  | 'title'
  | 'productName'
  | 'batchNumber'
  | 'dosage'
  | 'frequency'
  | 'weightKg'
  | 'diagnosis'
  | 'treatment'
  | 'clinic'
  | 'vetName'
  | 'notes';

const MULTILINE: ReadonlySet<TextKey> = new Set(['diagnosis', 'treatment', 'notes']);

const QUICK_PICKS: { key: TranslationKey; add: { months?: number; years?: number } }[] = [
  { key: 'health.quickMonth', add: { months: 1 } },
  { key: 'health.quick3Months', add: { months: 3 } },
  { key: 'health.quick6Months', add: { months: 6 } },
  { key: 'health.quickYear', add: { years: 1 } },
];

const emptyInput = (petId: number, type: number | null, today: string): PetHealthRecordInput => ({
  petId,
  type,
  occurredOn: today,
  title: '',
  productName: '',
  batchNumber: '',
  validUntil: null,
  dosage: '',
  frequency: '',
  diagnosis: '',
  treatment: '',
  weightKg: '',
  endsOn: null,
  nextDueOn: null,
  clinic: '',
  vetName: '',
  notes: '',
  followUpOfRecordId: null,
  attachments: [],
});

/** "Log the next one": the new record starts as the due item's kind, product, title, clinic and vet. */
function followUpInput(
  petId: number,
  due: PetHealthRecordDto,
  today: string
): PetHealthRecordInput {
  return {
    ...emptyInput(petId, due.type, today),
    title: due.title ?? '',
    productName: due.productName ?? '',
    dosage: due.dosage ?? '',
    frequency: due.frequency ?? '',
    clinic: due.clinic ?? '',
    vetName: due.vetName ?? '',
    followUpOfRecordId: due.id,
  };
}

/**
 * Add or edit one health record (backend `docs/community/health-records.md` §6.6). One component,
 * two routes: `AddPetHealthRecord` (`pets/:petId/health/new`, optionally `type` and `followUpOf`)
 * and `EditPetHealthRecord` (`pets/:petId/health/:recordId/edit`). Which details are asked for, and
 * which are required, comes from `/enums` (`fieldsFor`): the API's own table, never a copy here.
 * Files (FE-H3) come last: picked here, uploaded one by one when the record is saved.
 */
export default function PetHealthRecordFormScreen() {
  const route = useRoute<any>();
  const petId = Number(route.params?.petId);
  const recordId = Number(route.params?.recordId);
  const isEdit = route.name === 'EditPetHealthRecord' && Number.isFinite(recordId);
  const followUpOf = Number(route.params?.followUpOf);
  const presetType = Number(route.params?.type);
  const headStart: PetHealthRecordDto | undefined = route.params?.record;
  const { isProviderProfile } = useAuth();
  const { t } = useLocale();
  const { leaveTo } = useAppNavigation();

  const overview = useHealthOverview();
  const pet = overview.data?.pets.find((p) => p.petId === petId);
  const existing = useResource<PetHealthRecordDto>(
    ['pet-health-records', recordId],
    () => getPetHealthRecord(recordId),
    // Seeds an editable form: load once, never refresh under the user's typing.
    {
      enabled: isEdit && !isProviderProfile,
      revalidate: false,
      errorFallback: t('health.detailLoadFailed'),
    }
  );
  const due = useResource<PetHealthRecordDto>(
    ['pet-health-records', followUpOf],
    () => getPetHealthRecord(followUpOf),
    { enabled: !isEdit && Number.isFinite(followUpOf) && !isProviderProfile, revalidate: false }
  );

  const back = () =>
    isEdit
      ? leaveTo('PetHealthRecordDetail', { petId, recordId })
      : leaveTo('PetHealth', { petId });
  const record = existing.data ?? headStart;
  const waitingFor =
    (isEdit && !record && existing.isLoading) || due.isLoading || overview.isLoading;
  const today = overview.data?.today ?? todayDateOnly();

  let body: React.ReactNode;
  if (isProviderProfile) {
    body = <MessageState icon="lock-closed-outline" message={t('health.businessLogin')} />;
  } else if (waitingFor) {
    body = <LoadingState />;
  } else if (overview.error && !overview.data) {
    body = <MessageState icon="alert-circle-outline" message={overview.error} />;
  } else if (!pet || (isEdit && record && record.petId !== petId)) {
    body = (
      <MessageState
        icon="paw-outline"
        message={t('health.notYourPet')}
        action={{ label: t('health.backToHealth'), onPress: () => leaveTo('HealthRecords') }}
      />
    );
  } else if (isEdit && !record) {
    body = (
      <MessageState
        icon="alert-circle-outline"
        message={existing.error ?? t('health.detailLoadFailed')}
      />
    );
  } else {
    const initial = isEdit
      ? toRecordInput(record!)
      : due.data && due.data.petId === petId
        ? followUpInput(petId, due.data, today)
        : emptyInput(
            petId,
            Number.isFinite(presetType) && presetType > 0 ? presetType : null,
            today
          );
    body = (
      <HealthRecordForm
        key={isEdit ? `edit-${recordId}` : `new-${due.data?.id ?? 'blank'}`}
        initial={initial}
        recordId={isEdit ? recordId : undefined}
        today={today}
        dueSoonDays={overview.data?.dueSoonDays ?? 7}
        onSaved={back}
      />
    );
  }

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={isEdit ? t('health.formTitleEdit') : t('health.formTitleAdd')}
      headerSubtitle={pet?.petName}>
      {body}
    </ScreenLayout>
  );
}

type FormProps = {
  initial: PetHealthRecordInput;
  recordId?: number;
  today: string;
  dueSoonDays: number;
  onSaved: () => void;
};

function HealthRecordForm({ initial, recordId, today, dueSoonDays, onSaved }: FormProps) {
  const { t } = useLocale();
  const { enums } = useEnums();
  const { showError, showSuccess } = useToast();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const gutter = usePageGutter();
  const scrollRef = useRef<ScrollView>(null);

  const [values, setValues] = useState<PetHealthRecordInput>(initial);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // "Uploading {n} of {total}…" while the new files go up, one request each.
  const [uploading, setUploading] = useState<{ n: number; total: number } | null>(null);
  const set = <K extends keyof PetHealthRecordInput>(key: K, value: PetHealthRecordInput[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const fields = fieldsFor(enums?.petHealthRecordType, values.type);
  const allows = (field: HealthRecordField) =>
    values.type != null && (!fields || fields.allowed.has(field));
  const requires = (field: HealthRecordField) => !!fields?.required.has(field);

  const allErrors = useMemo(
    () => validateHealthRecord(values, fields, today),
    [values, fields, today]
  );
  const errors = hasAttemptedSave ? allErrors : {};
  const errorText = (field: HealthFormField) => (errors[field] ? t(errors[field]!) : undefined);

  const type = values.type ?? 0;
  const textFields: { key: TextKey; label: TranslationKey; field?: HealthRecordField }[] = [
    { key: 'title', label: titleLabelKey(type), field: 'title' },
    { key: 'productName', label: productLabelKey(type), field: 'productName' },
    { key: 'batchNumber', label: 'health.batchNumber', field: 'batchNumber' },
    { key: 'dosage', label: 'health.dosage', field: 'dosage' },
    { key: 'frequency', label: 'health.frequency', field: 'frequency' },
    { key: 'weightKg', label: 'health.weightKg', field: 'weightKg' },
    { key: 'diagnosis', label: diagnosisLabelKey(type), field: 'diagnosis' },
    { key: 'treatment', label: 'health.treatment', field: 'treatment' },
  ];
  const shownText = textFields.filter((f) => !f.field || allows(f.field));
  // Clinic, vet and notes apply to every kind, once a kind is chosen.
  const always: TextKey[] = values.type != null ? ['clinic', 'vetName', 'notes'] : [];

  const save = async () => {
    setHasAttemptedSave(true);
    if (Object.keys(allErrors).length > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setIsSubmitting(true);
    try {
      // Files first, one request each; a file an earlier try already uploaded isn't sent again.
      const uploaded = await uploadAttachments(values.attachments, (n, total) =>
        setUploading({ n, total })
      );
      setUploading(null);
      if (uploaded.items) set('attachments', uploaded.items);
      const body = toRecordBody(values, fields, uploaded.body);
      if (recordId) await updatePetHealthRecord(recordId, body);
      else await createPetHealthRecord(body);
      showSuccess(t('health.saved'));
      onSaved();
    } catch (error) {
      showError(getErrorMessage(error, t('health.saveFailed')));
    } finally {
      setUploading(null);
      setIsSubmitting(false);
    }
  };

  // Enter walks the text fields in the order they are drawn; dates and pickers sit outside it.
  const chain: FieldSpec[] = [...shownText.map((f) => f.key), ...always].map((key) =>
    MULTILINE.has(key as TextKey) ? { name: key, multiline: true as const } : key
  );
  const form = useFormChain(chain, save);

  const textInput = (key: TextKey, label: string, required = false) => {
    const errorKey = key as HealthFormField;
    const error = errorText(errorKey);
    const multiline = MULTILINE.has(key);
    const isWeight = key === 'weightKg';
    return (
      <View key={key} style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
          {label}
          {required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
        </Text>
        <TextInput
          {...form.field(key)}
          accessibilityLabel={label}
          value={values[key]}
          onChangeText={(text) => set(key, isWeight ? decimalInput(text) : text)}
          placeholderTextColor={placeholderColor}
          maxLength={isWeight ? 7 : HEALTH_TEXT_MAX[key as keyof typeof HEALTH_TEXT_MAX]}
          multiline={multiline}
          numberOfLines={multiline ? 3 : undefined}
          textAlignVertical={multiline ? 'top' : undefined}
          keyboardType={isWeight ? 'decimal-pad' : undefined}
          inputMode={isWeight ? 'decimal' : undefined}
          style={multiline ? { minHeight: 88 } : undefined}
          className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${error ? 'border-red-500' : borderColor}`}
        />
        {error ? <Text className="mt-1 text-xs text-red-500">{error}</Text> : null}
      </View>
    );
  };

  const changeType = (next: number) => {
    setValues((v) => ({
      ...v,
      type: next,
      // A follow-up completes a due item of its own kind; a new kind drops it.
      followUpOfRecordId: next === v.type ? v.followUpOfRecordId : null,
    }));
  };

  const pickValidUntil = (value: string | null) => {
    setValues((v) => ({
      ...v,
      validUntil: value,
      // A vaccine valid until a date is due again on it: fill the next due date when it's empty.
      nextDueOn:
        value && !v.nextDueOn && v.type === PetHealthRecordType.Vaccination ? value : v.nextDueOn,
    }));
  };

  const recordDate = values.occurredOn ?? today;
  const dueDays = values.nextDueOn ? daysUntil(values.nextDueOn, today) : null;
  const dueHint =
    dueDays == null
      ? t('health.nextDueHint')
      : dueDays < 0
        ? null
        : dueDays <= dueSoonDays
          ? t('health.nextDueHintSoon')
          : t('health.nextDueHint');

  const issues = (
    [
      ['type', t('health.chooseType')],
      ['occurredOn', t('health.date')],
      ['title', t(titleLabelKey(type))],
      ['productName', t(productLabelKey(type))],
      ['weightKg', t('health.weightKg')],
      ['validUntil', t('health.validUntil')],
      ['endsOn', t(endsOnLabelKey(type))],
      ['nextDueOn', t('health.nextDueOn')],
    ] as const
  )
    .filter(([key]) => !!errors[key])
    .map(([key, label]) => ({ label, message: t(errors[key]!) }));

  return (
    <ScrollView
      ref={scrollRef}
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: 24,
        paddingBottom: 32,
        paddingHorizontal: gutter.value,
      }}>
      <FormCard>
        <RecordTypePicker value={values.type} onChange={changeType} error={errorText('type')} />

        <DateField
          label={t('health.date')}
          value={values.occurredOn}
          onChange={(v) => set('occurredOn', v)}
          required
          minDate={EARLIEST_RECORD_DATE}
          maxDate={today}
          error={errorText('occurredOn')}
        />

        {values.type != null ? (
          <>
            {shownText
              .filter((f) => f.key !== 'diagnosis' && f.key !== 'treatment')
              .map((f) => textInput(f.key, t(f.label), !!f.field && requires(f.field)))}

            {allows('validUntil') ? (
              <DateField
                label={t('health.validUntil')}
                value={values.validUntil}
                onChange={pickValidUntil}
                clearable
                minDate={addToDateOnly(recordDate, { days: 1 })}
                error={errorText('validUntil')}
              />
            ) : null}

            {shownText
              .filter((f) => f.key === 'diagnosis' || f.key === 'treatment')
              .map((f) => textInput(f.key, t(f.label), !!f.field && requires(f.field)))}

            {allows('endsOn') ? (
              <DateField
                label={t(endsOnLabelKey(type))}
                value={values.endsOn}
                onChange={(v) => set('endsOn', v)}
                clearable
                minDate={recordDate}
                error={errorText('endsOn')}
              />
            ) : null}

            {textInput('clinic', t('health.clinic'))}
            {textInput('vetName', t('health.vetName'))}

            {allows('nextDueOn') ? (
              <DateField
                label={t('health.nextDueOn')}
                value={values.nextDueOn}
                onChange={(v) => set('nextDueOn', v)}
                clearable
                minDate={addToDateOnly(recordDate, { days: 1 })}
                maxDate={addToDateOnly(recordDate, { years: 5 })}
                error={errorText('nextDueOn')}
                hint={
                  dueHint ? (
                    <Text style={{ fontSize: 12, color: hex.subtext }}>{dueHint}</Text>
                  ) : null
                }>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {QUICK_PICKS.map((pick) => {
                    const date = addToDateOnly(recordDate, pick.add);
                    const selected = values.nextDueOn === date;
                    return (
                      <Pressable
                        key={pick.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => set('nextDueOn', date)}
                        style={{
                          minHeight: 36,
                          justifyContent: 'center',
                          paddingHorizontal: 12,
                          borderRadius: 18,
                          borderWidth: 1,
                          borderColor: selected ? BRAND_GREEN : hex.border,
                          backgroundColor: selected ? '#E6FAF0' : hex.card,
                        }}>
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '600',
                            color: selected ? '#047857' : hex.text,
                          }}>
                          {t(pick.key)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </DateField>
            ) : null}

            <FollowUpPicker
              petId={values.petId}
              type={values.type}
              selfId={recordId}
              value={values.followUpOfRecordId}
              onChange={(id) => set('followUpOfRecordId', id)}
            />

            {textInput('notes', t('health.notes'))}

            {/* An older API says nothing about files: the section then stays away. */}
            {values.attachments ? (
              <AttachmentPicker
                value={values.attachments}
                onChange={(next) => set('attachments', next)}
                disabled={isSubmitting}
              />
            ) : null}
          </>
        ) : null}

        <FormIssues compact issues={issues} className="mb-3 mt-2" />
        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={save}
          style={{ opacity: isSubmitting ? 0.7 : 1 }}
          className="mt-2 items-center rounded-2xl bg-brand-500 py-4">
          {uploading ? (
            <Text className="text-lg font-bold text-brand-900">
              {t('health.uploading', { n: uploading.n, total: uploading.total })}
            </Text>
          ) : isSubmitting ? (
            <ActivityIndicator color={ON_BRAND_GREEN} />
          ) : (
            <Text className="text-lg font-bold text-brand-900">{t('health.save')}</Text>
          )}
        </Pressable>
      </FormCard>
    </ScrollView>
  );
}
