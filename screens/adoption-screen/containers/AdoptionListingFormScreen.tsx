import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import FormIssues from '../../../components/shared/FormIssues';
import SpeciesPicker from '../../../components/shared/SpeciesPicker';
import LegalDocumentModal from '../../../components/shared/LegalDocumentModal';
import { ChoiceChips, MultiChoiceChips } from '../../../components/shared/ChoiceChips';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import Avatar from '../../../components/shared/Avatar';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityGuidelinesGate } from '../../../hooks/useCommunityGuidelinesGate';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import { formatShortDate } from '../../../i18n/dates';
import { formatDateOnly, parseDateOnly } from '../../../services/date-only';
import { ApiError, getErrorMessage } from '../../../services/http';
import type { LegalDoc } from '../../../services/legal';
import { PetSpecies, getPets } from '../../../services/pets';
import { getUser } from '../../../services/users';
import {
  ADOPTION_MAX_FOSTER_WEEKS,
  AdoptionListingPurpose,
  AdoptionListingStatus,
  AdoptionSituation,
  AdoptionSize,
  FOSTER_PROVISIONS,
  createAdoptionListing,
  getAdoptionListing,
  getAdoptionSummary,
  updateAdoptionListing,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import { ApprovalStatus } from '../../../services/service-providers';
import DateField from '../../pet-health-record-form-screen/components/DateField';
import { addToDateOnly } from '../../pet-health-record-form-screen/healthDates';
import { isUnder18 } from '../adoptionFormat';
import { needsGuidelines, serverFieldErrors } from '../adoptionErrors';
import ApproximateAgeHelper from '../components/ApproximateAgeHelper';
import ListingPhotosField from '../components/ListingPhotosField';
import TriStateChips from '../components/TriStateChips';
import {
  EMPTY_LISTING_FORM,
  availableFromRule,
  birthDateFromAge,
  isFosterValues,
  listingValuesFromListing,
  listingValuesFromPet,
  rereviewedFieldsChanged,
  toListingDraft,
  toListingFormValues,
  type ListingFormValues,
} from '../listingForm';
import { validateListing, type ListingField } from '../listingValidation';
import { useFormBaseline, useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';

const EXOTIC: readonly number[] = [
  PetSpecies.Parrot,
  PetSpecies.Turtle,
  PetSpecies.Snake,
  PetSpecies.Other,
];
const today = () => formatDateOnly(new Date());

/**
 * Add a listing, edit one, or "List again" (backend `docs/community/adoption-frontend.md` §6.3.3).
 * One container for `CreateAdoptionListing` (`community/adoption/new`, optional `fromPetId`,
 * `fromListingId`) and `EditAdoptionListing` (`community/adoption/:listingId/edit`). Photos upload at
 * submit. An edit of reviewed content on an approved listing sends it back to review (§4.5); while
 * people wait for an answer those fields are locked. Fostering (FE-FO1, `fostering.md` §5.2): the
 * first question on create is "a new home" or "a temporary home" (`?purpose=foster` starts on the
 * second), fixed afterwards; a foster listing adds its weeks, what the lister provides and whether
 * the carer may keep the animal, and while the animal is in a temporary home only the free details
 * can change.
 */
export default function AdoptionListingFormScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile, isAdmin, currentUser } = useAuth();
  const { t } = useLocale();
  const isEdit = route.name === 'EditAdoptionListing';
  const listingId = Number(route.params?.listingId);
  const fromListingId = Number(route.params?.fromListingId);
  const fromPetId = Number(route.params?.fromPetId);
  const startPurpose =
    route.params?.purpose === 'foster'
      ? AdoptionListingPurpose.Foster
      : AdoptionListingPurpose.Adoption;
  const headStart: AdoptionListingDto | undefined = route.params?.listing;
  const userId = currentUser?.id ?? 0;
  const enabled = !isProviderProfile && userId > 0;

  const original = useResource<AdoptionListingDto>(
    ['adoption-listings', listingId, userId, 'form'],
    () => getAdoptionListing(listingId),
    { enabled: enabled && isEdit && !headStart, revalidate: false }
  );
  const relist = useResource<AdoptionListingDto>(
    ['adoption-listings', fromListingId, userId, 'relist'],
    () => getAdoptionListing(fromListingId),
    { enabled: enabled && !isEdit && Number.isFinite(fromListingId), revalidate: false }
  );
  const pets = useResource(['pets', userId], () => getPets(userId), {
    enabled: enabled && !isEdit,
  });
  const user = useResource(['users', userId], () => getUser(userId), {
    enabled,
    revalidate: false,
  });
  const summary = useResource(['adoption-listings', 'summary', userId], getAdoptionSummary, {
    enabled: enabled && !isEdit,
  });

  const back = () =>
    isEdit ? leaveTo('AdoptionListingDetail', { listingId }) : leaveTo('AdoptionList');
  const editing = isEdit ? (headStart ?? original.data) : undefined;

  let body: React.ReactNode = null;
  if (isProviderProfile) {
    body = <MessageState icon="lock-closed-outline" message={t('adoption.blockProviderProfile')} />;
  } else if (
    (isEdit && !editing) ||
    (!isEdit && Number.isFinite(fromListingId) && relist.isLoading)
  ) {
    body = original.error ? (
      <MessageState icon="alert-circle-outline" tone="error" message={original.error} />
    ) : (
      <LoadingState />
    );
  } else if (
    user.isLoading ||
    (!isEdit && summary.isLoading) ||
    (!isEdit && Number.isFinite(fromPetId) && pets.isLoading)
  ) {
    // The form seeds itself once (city, date of birth, the chosen pet), so it waits for them.
    body = <LoadingState />;
  } else if (editing && !editing.isMine && !isAdmin) {
    body = <MessageState icon="lock-closed-outline" message={t('adoption.onlyOwnListings')} />;
  } else if (
    editing &&
    (editing.takenDown ||
      editing.status === AdoptionListingStatus.Adopted ||
      editing.status === AdoptionListingStatus.Withdrawn)
  ) {
    body = (
      <MessageState
        icon="lock-closed-outline"
        message={t('adoption.cannotEditClosed')}
        action={{
          label: t('adoption.listAgain'),
          onPress: () =>
            navigation.navigate('CreateAdoptionListing', { fromListingId: editing.id }),
        }}
      />
    );
  } else if (isUnder18(user.data?.dateOfBirth, today())) {
    body = <MessageState icon="person-outline" message={t('adoption.underageToList')} />;
  } else if (
    !isEdit &&
    summary.data?.maxOpenListings != null &&
    summary.data.activeListings >= summary.data.maxOpenListings
  ) {
    body = (
      <MessageState
        icon="albums-outline"
        message={t('adoption.listingCap', { n: summary.data.maxOpenListings })}
        action={{
          label: t('adoption.myAdoptions'),
          onPress: () => navigation.navigate('MyAdoptions'),
        }}
      />
    );
  }

  const initial = useMemo<ListingFormValues>(() => {
    if (editing) return toListingFormValues(editing);
    if (relist.data) return listingValuesFromListing(relist.data);
    const pet = pets.data?.find((p) => Number(p.id) === fromPetId);
    const base = {
      ...EMPTY_LISTING_FORM,
      purpose: startPurpose,
      city: user.data?.address?.city ?? '',
    };
    return pet ? listingValuesFromPet(pet, base) : base;
    // Seeded once per source; the form owns its values after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, relist.data?.id, !!pets.data, !!user.data]);

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={isEdit ? t('adoption.formTitleEdit') : t('adoption.formTitleCreate')}>
      {body ?? (
        <ListingForm
          key={`${editing?.id ?? relist.data?.id ?? 'new'}`}
          initial={initial}
          original={editing}
          relistTakenDown={!!relist.data?.takenDown}
          pets={isEdit || relist.data ? [] : (pets.data ?? [])}
          onSaved={(saved) =>
            isEdit
              ? leaveTo('AdoptionListingDetail', { listingId })
              : navigation.replace('AdoptionListingDetail', { listingId: saved.id, listing: saved })
          }
          onLockedByRequest={() => original.refresh()}
        />
      )}
    </ScreenLayout>
  );
}

type FormProps = {
  initial: ListingFormValues;
  original?: AdoptionListingDto;
  relistTakenDown: boolean;
  pets: Awaited<ReturnType<typeof getPets>>;
  onSaved: (saved: AdoptionListingDto) => void;
  onLockedByRequest: () => void;
};

function ListingForm({
  initial,
  original,
  relistTakenDown,
  pets,
  onSaved,
  onLockedByRequest,
}: FormProps) {
  const { t, tEnum, language } = useLocale();
  const { showError, showSuccess } = useToast();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const gutter = usePageGutter();
  const scrollRef = useRef<ScrollView>(null);
  const [values, setValues] = useState<ListingFormValues>(initial);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReadyDate, setShowReadyDate] = useState(!!initial.availableFrom);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  // The server's word on a field (the content filter), until the field changes.
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const gate = useCommunityGuidelinesGate();
  // Leaving asks while the form differs from what it opened with (review 2026-12-16, T23).
  const { dirty } = useFormBaseline(values);
  const { release } = useUnsavedChangesGuard(dirty);
  const set = <K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setServerErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
  };

  const isCreate = !original;
  const now = today();
  // While the animal is in a temporary home only the free details may change (fostering.md §3.4).
  const fostered = original?.status === AdoptionListingStatus.Fostered;
  const locked = (original?.openRequestCount ?? 0) > 0 || fostered;
  const foster = isFosterValues(values);
  const allErrors = validateListing(values, {
    today: now,
    isCreate,
    foundHoldUntil: original?.foundHoldUntil,
  });
  const errors = attempted ? allErrors : {};
  const err = (field: ListingField) =>
    errors[field] ? t(errors[field]!) : serverErrors[field] || undefined;
  const rule = availableFromRule(values, now, original?.foundHoldUntil);

  const declinedNeedsChanges =
    !!original && original.approvalStatus === ApprovalStatus.Declined && !original.takenDown;
  const requeues =
    !!original &&
    original.approvalStatus === ApprovalStatus.Approved &&
    rereviewedFieldsChanged(values, original);
  const submitLabel = isCreate
    ? t('adoption.submitForReview')
    : declinedNeedsChanges || requeues
      ? t('adoption.saveAndResubmit')
      : t('adoption.saveChanges');

  const lang = (language === 'sr' || language === 'ru' ? language : 'en') as 'en' | 'sr' | 'ru';
  const save = async () => {
    setAttempted(true);
    if (Object.keys(allErrors).length > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // The Community guidelines, before a member's first post (FE-A7).
    if (!(await gate.ensureAccepted())) return;
    setSubmitting(true);
    try {
      const draft = toListingDraft(values, original, lang);
      const saved = original
        ? await updateAdoptionListing(original.id, draft)
        : await createAdoptionListing(draft);
      showSuccess(
        isCreate || declinedNeedsChanges || requeues
          ? t('adoption.submittedToast')
          : t('adoption.savedToast')
      );
      release();
      onSaved(saved);
    } catch (error) {
      if (error instanceof ApiError && error.status === 413)
        showError(t('adoption.photosTooLarge'));
      else showError(getErrorMessage(error, t('adoption.saveFailed')));
      setServerErrors(serverFieldErrors(error));
      if (needsGuidelines(error)) void gate.reopen();
      if (
        error instanceof ApiError &&
        (error.hasCode('Error_AdoptionListingHasOpenRequests') ||
          error.hasCode('Adoption_EditLocked'))
      ) {
        onLockedByRequest();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const text = (
    key:
      | 'title'
      | 'name'
      | 'breed'
      | 'color'
      | 'description'
      | 'healthNotes'
      | 'city'
      | 'municipality'
      | 'adopterRequirements',
    label: string,
    opts: {
      required?: boolean;
      max: number;
      multiline?: boolean;
      placeholder?: string;
      disabled?: boolean;
      error?: string;
      counter?: boolean;
    } = { max: 100 }
  ) => (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
        {label}
        {opts.required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={opts.disabled ? t('adoption.lockedWhileRequests') : undefined}
        value={values[key]}
        editable={!opts.disabled}
        onChangeText={(v) => set(key, v)}
        maxLength={opts.max}
        placeholder={opts.placeholder}
        placeholderTextColor={placeholderColor}
        multiline={opts.multiline}
        numberOfLines={opts.multiline ? 4 : undefined}
        textAlignVertical={opts.multiline ? 'top' : undefined}
        style={[
          opts.multiline ? { minHeight: 100 } : null,
          opts.disabled ? { opacity: 0.6 } : null,
        ]}
        className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${opts.error || serverErrors[key] ? 'border-red-500' : borderColor}`}
      />
      {opts.counter ? (
        <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
          {t('adoption.charCount', { n: values[key].length, max: opts.max })}
        </Text>
      ) : null}
      {opts.error || serverErrors[key] ? (
        <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
          {opts.error || serverErrors[key]}
        </Text>
      ) : null}
    </View>
  );

  const heading = (key: TranslationKey) => (
    <Text
      style={{ fontSize: 16, fontWeight: '700', color: hex.text, marginTop: 8, marginBottom: 12 }}
      accessibilityRole="header">
      {t(key)}
    </Text>
  );
  const note = (value: string, tone: 'info' | 'warn' = 'info') => (
    <View
      style={{
        flexDirection: 'row',
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
        backgroundColor: tone === 'warn' ? '#FEF3C7' : hex.inputBg,
      }}>
      <Ionicons
        name={tone === 'warn' ? 'alert-circle-outline' : 'information-circle-outline'}
        size={18}
        color={tone === 'warn' ? '#92400E' : hex.subtext}
      />
      <Text
        style={{
          flex: 1,
          marginLeft: 8,
          fontSize: 13,
          color: tone === 'warn' ? '#92400E' : hex.text,
        }}>
        {value}
      </Text>
    </View>
  );

  const issues = (Object.keys(errors) as ListingField[]).map((field) => ({
    message: t(errors[field]!),
  }));
  const readyHint =
    rule.reason === 'young'
      ? t('adoption.availableFromHintYoung')
      : rule.reason === 'hold' && original?.foundHoldUntil
        ? t('adoption.availableFromHintHold', {
            date: formatShortDate(parseDateOnly(original.foundHoldUntil)!),
          })
        : rule.reason === 'found'
          ? t('adoption.availableFromHintFound')
          : undefined;

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: gutter.value,
        paddingTop: 16,
        paddingBottom: 32,
      }}>
      <FormCard>
        {note(foster ? t('adoption.freeRuleFoster') : t('adoption.freeRule'))}

        {isCreate && pets.length > 0 ? (
          <View style={{ marginBottom: 16 }}>
            {heading('adoption.startFromPet')}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {pets.map((pet) => {
                const chosen = values.petId === Number(pet.id);
                return (
                  <Pressable
                    key={pet.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: chosen }}
                    aria-checked={chosen}
                    onPress={() => setValues((v) => listingValuesFromPet(pet, v))}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      minHeight: 44,
                      paddingHorizontal: 10,
                      borderRadius: 999,
                      borderWidth: chosen ? 2 : 1,
                      borderColor: chosen ? BRAND_GREEN : hex.border,
                    }}>
                    <Avatar
                      uri={pet.photos.find((p) => p.isSelected)?.src ?? pet.photos[0]?.src ?? null}
                      name={pet.name}
                      size={28}
                      placeholderClassName="bg-brand-50"
                      textClassName="text-xs font-bold text-brand-700"
                    />
                    <Text style={{ color: hex.text, fontSize: 14 }}>{pet.name}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: values.petId == null }}
                aria-checked={values.petId == null}
                onPress={() => setValues({ ...EMPTY_LISTING_FORM, city: values.city })}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: hex.border,
                }}>
                <Text style={{ color: hex.text, fontSize: 14 }}>{t('adoption.startEmpty')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {original && fostered ? note(t('adoption.lockedWhileFostered'), 'warn') : null}
        {original && locked && !fostered ? note(t('adoption.lockedWhileRequests'), 'warn') : null}
        {original && declinedNeedsChanges ? note(t('adoption.declinedResubmitNote'), 'warn') : null}
        {original && !locked && requeues ? note(t('adoption.editRequeuesWarning'), 'warn') : null}

        {isCreate ? (
          <ChoiceChips
            label={t('adoption.purposeQuestion')}
            required
            options={[
              { value: AdoptionListingPurpose.Adoption, label: t('adoption.purposeAdoption') },
              { value: AdoptionListingPurpose.Foster, label: t('adoption.purposeFoster') },
            ]}
            value={values.purpose}
            onChange={(purpose) => set('purpose', purpose ?? AdoptionListingPurpose.Adoption)}
          />
        ) : (
          <View style={{ marginBottom: 16 }}>
            {note(foster ? t('adoption.purposeFixedFoster') : t('adoption.purposeFixedAdoption'))}
          </View>
        )}

        <ListingPhotosField
          photos={values.photos}
          onChange={(photos) => set('photos', photos)}
          onTooBig={() => showError(t('adoption.photoTooBig'))}
          disabled={locked}
          error={err('photos')}
          note={relistTakenDown ? t('adoption.relistNoPhotos') : undefined}
        />

        {text('title', t('adoption.titleLabel'), {
          required: true,
          max: 100,
          placeholder: t('adoption.titlePlaceholder'),
          disabled: locked,
          error: err('title'),
          counter: true,
        })}

        {heading('adoption.animalSection')}
        <View
          pointerEvents={locked ? 'none' : 'auto'}
          style={locked ? { opacity: 0.6 } : undefined}>
          <SpeciesPicker
            value={values.species}
            onChange={(species) => set('species', species)}
            detail={values.speciesDetail}
            onChangeDetail={(d) => set('speciesDetail', d)}
            label={t('adoption.filterSpecies')}
            error={err('species')}
            detailError={err('speciesDetail')}
            notice={
              values.species != null && EXOTIC.includes(values.species)
                ? t('adoption.speciesNotice')
                : undefined
            }
          />
        </View>
        {text('name', t('adoption.name'), {
          max: 50,
          placeholder: t('adoption.namePlaceholder'),
          disabled: locked,
        })}
        {values.mixedBreed
          ? null
          : text('breed', t('adoption.breed'), { max: 100, disabled: locked })}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: values.mixedBreed, disabled: locked }}
          aria-checked={values.mixedBreed}
          disabled={locked}
          onPress={() => set('mixedBreed', !values.mixedBreed)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 44,
            marginTop: -8,
            marginBottom: 8,
          }}>
          <Ionicons
            name={values.mixedBreed ? 'checkbox' : 'square-outline'}
            size={22}
            color={values.mixedBreed ? BRAND_GREEN : '#9CA3AF'}
          />
          <Text style={{ marginLeft: 8, color: hex.text, fontSize: 14 }}>
            {t('adoption.mixedBreed')}
          </Text>
        </Pressable>
        <ChoiceChips
          label={t('adoption.sex')}
          required
          options={[1, 2, 3].map((v) => ({ value: v, label: tEnum('sex', v, '') }))}
          value={values.sex}
          onChange={(sex) => set('sex', sex)}
          error={err('sex')}
        />
        <View
          pointerEvents={locked ? 'none' : 'auto'}
          style={locked ? { opacity: 0.6 } : undefined}>
          <DateField
            label={t('adoption.birthDate')}
            value={values.birthDate}
            onChange={(v) => set('birthDate', v)}
            required
            minDate={addToDateOnly(now, { years: -80 })}
            maxDate={now}
            error={err('birthDate')}
          />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: values.isBirthDateEstimated }}
            aria-checked={values.isBirthDateEstimated}
            onPress={() => set('isBirthDateEstimated', !values.isBirthDateEstimated)}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
            <Ionicons
              name={values.isBirthDateEstimated ? 'checkbox' : 'square-outline'}
              size={22}
              color={values.isBirthDateEstimated ? BRAND_GREEN : '#9CA3AF'}
            />
            <Text style={{ marginLeft: 8, color: hex.text, fontSize: 14 }}>
              {t('adoption.birthDateEstimated')}
            </Text>
          </Pressable>
          <ApproximateAgeHelper
            onApply={(years, months) =>
              setValues((v) => ({
                ...v,
                birthDate: birthDateFromAge(years, months, now),
                isBirthDateEstimated: true,
              }))
            }
          />
        </View>
        {values.species === PetSpecies.Dog || values.species === PetSpecies.Cat ? (
          <Text style={{ fontSize: 12, color: hex.subtext, marginBottom: 12 }}>
            {t('adoption.ageBandHint')}
          </Text>
        ) : null}
        {rule.required || showReadyDate ? (
          <DateField
            label={t('adoption.availableFrom')}
            value={values.availableFrom}
            onChange={(v) => set('availableFrom', v)}
            required={rule.required}
            clearable={!rule.required}
            minDate={rule.min ?? now}
            maxDate={rule.max}
            error={err('availableFrom')}
            hint={
              readyHint ? (
                <Text style={{ fontSize: 12, color: hex.subtext }}>{readyHint}</Text>
              ) : undefined
            }
          />
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setShowReadyDate(true)}
            style={{ minHeight: 44, justifyContent: 'center', marginBottom: 8 }}>
            <Text style={{ color: hex.link, fontWeight: '600', fontSize: 14 }}>
              {t('adoption.setReadyDate')}
            </Text>
          </TouchableOpacity>
        )}
        <ChoiceChips
          label={t('adoption.size')}
          required={values.species === PetSpecies.Dog}
          allowClear={values.species !== PetSpecies.Dog}
          options={Object.values(AdoptionSize).map((s) => ({
            value: s as number,
            label: tEnum('adoptionSize', s, ''),
          }))}
          value={values.size}
          onChange={(size) => set('size', size)}
          error={err('size')}
        />
        {text('color', t('adoption.color'), { max: 100, disabled: locked })}

        {heading('adoption.about')}
        {text('description', t('adoption.description'), {
          required: true,
          max: 4000,
          multiline: true,
          placeholder: t('adoption.descriptionPlaceholder'),
          disabled: locked,
          error: err('description'),
          counter: true,
        })}

        {heading('adoption.temperament')}
        <TriStateChips
          label={t('adoption.goodWithChildren')}
          value={values.goodWithChildren}
          onChange={(v) => set('goodWithChildren', v)}
          unknownKey="adoption.triNotTested"
        />
        <TriStateChips
          label={t('adoption.goodWithDogs')}
          value={values.goodWithDogs}
          onChange={(v) => set('goodWithDogs', v)}
          unknownKey="adoption.triNotTested"
        />
        <TriStateChips
          label={t('adoption.goodWithCats')}
          value={values.goodWithCats}
          onChange={(v) => set('goodWithCats', v)}
          unknownKey="adoption.triNotTested"
        />
        <TriStateChips
          label={t('adoption.houseTrained')}
          value={values.houseTrained}
          onChange={(v) => set('houseTrained', v)}
          unknownKey="adoption.triNotTested"
        />

        {heading('adoption.health')}
        <TriStateChips
          label={t('adoption.vaccinated')}
          value={values.isVaccinated}
          onChange={(v) => set('isVaccinated', v)}
          unknownKey="adoption.triUnknown"
        />
        <TriStateChips
          label={t('adoption.dewormed')}
          value={values.isDewormed}
          onChange={(v) => set('isDewormed', v)}
          unknownKey="adoption.triUnknown"
        />
        <TriStateChips
          label={t('adoption.sterilized')}
          value={values.isSterilized}
          onChange={(v) => set('isSterilized', v)}
          unknownKey="adoption.triUnknown"
        />
        <TriStateChips
          label={t('adoption.microchipped')}
          value={values.isMicrochipped}
          onChange={(v) => set('isMicrochipped', v)}
          unknownKey="adoption.triUnknown"
        />
        {text('healthNotes', t('adoption.healthNotes'), {
          max: 2000,
          multiline: true,
          disabled: locked,
          counter: true,
        })}
        <Text style={{ fontSize: 12, color: hex.subtext, marginTop: -8, marginBottom: 12 }}>
          {t('adoption.chipNumberWarning')}
        </Text>

        {heading('adoption.situation')}
        <View
          pointerEvents={locked ? 'none' : 'auto'}
          style={locked ? { opacity: 0.6 } : undefined}>
          <ChoiceChips
            label={t('adoption.situation')}
            required
            options={Object.values(AdoptionSituation).map((s) => ({
              value: s as number,
              label: tEnum('adoptionSituation', s, ''),
            }))}
            value={values.situation}
            onChange={(situation) => set('situation', situation)}
            error={err('situation')}
          />
        </View>
        {values.situation === AdoptionSituation.FoundStray
          ? note(t('adoption.situationFoundNotice'))
          : null}
        {text('city', t('adoption.city'), {
          required: true,
          max: 100,
          placeholder: t('adoption.filterCityPlaceholder'),
          disabled: locked,
          error: err('city'),
        })}
        {text('municipality', t('adoption.municipality'), { max: 100, disabled: locked })}
        <Text style={{ fontSize: 12, color: hex.subtext, marginTop: -8, marginBottom: 12 }}>
          {t('adoption.locationPrivacy')}
        </Text>

        {foster ? (
          <View>
            {heading('adoption.fosterSection')}
            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
                {t('adoption.fosterWeeksLabel')}
                <Text style={{ color: '#EF4444' }}> *</Text>
              </Text>
              <TextInput
                accessibilityLabel={t('adoption.fosterWeeksLabel')}
                accessibilityHint={locked ? t('adoption.lockedWhileRequests') : undefined}
                value={values.fosterWeeks}
                editable={!locked}
                onChangeText={(v) => set('fosterWeeks', v.replace(/[^\d]/g, ''))}
                keyboardType="number-pad"
                maxLength={2}
                placeholder={t('adoption.fosterWeeksPlaceholder')}
                placeholderTextColor={placeholderColor}
                style={locked ? { opacity: 0.6 } : undefined}
                className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${err('fosterWeeks') ? 'border-red-500' : borderColor}`}
              />
              <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 4 }}>
                {t('adoption.fosterWeeksHint', { max: ADOPTION_MAX_FOSTER_WEEKS })}
              </Text>
              {err('fosterWeeks') ? (
                <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
                  {err('fosterWeeks')}
                </Text>
              ) : null}
            </View>
            <View
              pointerEvents={locked ? 'none' : 'auto'}
              style={locked ? { opacity: 0.6 } : undefined}>
              <MultiChoiceChips
                label={t('adoption.fosterProvidesQuestion')}
                options={FOSTER_PROVISIONS.map((bit) => ({
                  value: bit,
                  label: tEnum('fosterProvision', bit, ''),
                }))}
                value={FOSTER_PROVISIONS.filter((bit) => (values.fosterProvides & bit) === bit)}
                onChange={(bits) =>
                  set(
                    'fosterProvides',
                    bits.reduce((mask, bit) => mask | bit, 0)
                  )
                }
              />
              <ChoiceChips
                label={t('adoption.fosterMayKeepQuestion')}
                required
                options={[
                  { value: 1, label: t('adoption.triYes') },
                  { value: 0, label: t('adoption.triNo') },
                ]}
                value={values.fosterMayAdopt == null ? null : values.fosterMayAdopt ? 1 : 0}
                onChange={(v) => set('fosterMayAdopt', v == null ? null : v === 1)}
                error={err('fosterMayAdopt')}
              />
            </View>
            <Text style={{ fontSize: 12, color: hex.subtext, marginBottom: 12 }}>
              {t('adoption.fosterLitterNote')}
            </Text>
          </View>
        ) : null}

        {heading('adoption.conditionsSection')}
        {text(
          'adopterRequirements',
          t(foster ? 'adoption.carerRequirements' : 'adoption.adopterRequirements'),
          {
            max: 2000,
            multiline: true,
            placeholder: t('adoption.adopterRequirementsPlaceholder'),
            disabled: locked,
            counter: true,
          }
        )}

        {isCreate ? (
          <View style={{ marginBottom: 12 }}>
            {heading('adoption.confirmationsSection')}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: values.confirmsAdult }}
              aria-checked={values.confirmsAdult}
              accessibilityLabel={t('adoption.confirmAdult')}
              onPress={() => set('confirmsAdult', !values.confirmsAdult)}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
              <Ionicons
                name={values.confirmsAdult ? 'checkbox' : 'square-outline'}
                size={22}
                color={
                  values.confirmsAdult ? BRAND_GREEN : err('confirmsAdult') ? '#EF4444' : '#9CA3AF'
                }
              />
              <Text style={{ marginLeft: 8, color: hex.text, fontSize: 14 }}>
                {t('adoption.confirmAdult')} <Text style={{ color: '#EF4444' }}>*</Text>
              </Text>
            </Pressable>
            {err('confirmsAdult') ? (
              <Text className="text-xs text-red-500">{err('confirmsAdult')}</Text>
            ) : null}
            <Text style={{ marginTop: 8, fontSize: 13, color: hex.subtext }}>
              {t('adoption.legalPrefix')}
              <Text
                accessibilityRole="link"
                onPress={() => setLegal('terms')}
                style={{ color: hex.link, fontWeight: '600' }}>
                {t('adoption.termsLink')}
              </Text>
              {t('adoption.legalAnd')}
              <Text
                accessibilityRole="link"
                onPress={() => setLegal('privacy')}
                style={{ color: hex.link, fontWeight: '600' }}>
                {t('adoption.privacyLink')}
              </Text>
              {t('adoption.legalSuffix')}
            </Text>
          </View>
        ) : null}

        <FormIssues compact issues={issues} className="mb-3 mt-2" />
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={save}
          style={{ opacity: submitting ? 0.7 : 1 }}
          className="mt-2 items-center rounded-2xl bg-brand-500 py-4">
          {submitting ? (
            <ActivityIndicator color={ON_BRAND_GREEN} />
          ) : (
            <Text className="text-lg font-bold text-brand-900">{submitLabel}</Text>
          )}
        </Pressable>
      </FormCard>
      <LegalDocumentModal doc={legal} onClose={() => setLegal(null)} />
      {gate.modal}
    </ScrollView>
  );
}
