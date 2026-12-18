import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import FormIssues from '../../../components/shared/FormIssues';
import LegalDocumentModal from '../../../components/shared/LegalDocumentModal';
import AdoptionAgreementConsent from '../../../components/shared/AdoptionAgreementConsent';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useAdoptionAgreementInfo } from '../../../hooks/useAdoptionAgreementInfo';
import { useCommunityGuidelinesGate } from '../../../hooks/useCommunityGuidelinesGate';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import { formatDateOnly } from '../../../services/date-only';
import { ApiError, getErrorMessage } from '../../../services/http';
import type { LegalDoc } from '../../../services/legal';
import { getUser, type UserDto } from '../../../services/users';
import { isAgreementConsentRequired } from '../../../services/adoption-agreement';
import {
  getAdoptionListing,
  getAdoptionSummary,
  type AdoptionListingDto,
} from '../../../services/adoption-listings';
import {
  AdoptionHousingType,
  AdoptionYardType,
  createAdoptionRequest,
} from '../../../services/adoption-requests';
import { isFosterListing, isUnder18, listingFacts, requestCtaOf } from '../adoptionFormat';
import { needsGuidelines, serverFieldErrors } from '../adoptionErrors';
import ContactChoiceChips from '../components/ContactChoiceChips';
import RequestListingSummary, { toListingCard } from '../components/RequestListingSummary';
import {
  requestFormFromUser,
  toRequestWrite,
  type RequestFormOptions,
  type RequestFormValues,
} from '../requestForm';
import {
  REQUEST_CITY_MAX,
  REQUEST_CONTACT_MAX,
  REQUEST_EXPERIENCE_MAX,
  REQUEST_MESSAGE_MAX,
  REQUEST_OTHER_PETS_MAX,
  validateRequest,
  type RequestField,
} from '../requestValidation';

/**
 * Ask to adopt an animal (`/community/adoption/:listingId/request`, backend
 * `docs/community/adoption-frontend.md` §6.3.4): a message, the questions about the requester's
 * home, the contact to share if the giver accepts (nothing preselected), the 18+ box and, while
 * the agreement is published, the consent to sign it. Opened only through the listing's call to
 * action, and gated by the same rules, so a URL typed by hand meets the same answer.
 *
 * On a foster listing it is the offer of a temporary home (`fostering.md` §5.2, FE-FO2): the same
 * questions plus for how many weeks, and no agreement consent (no fostering agreement exists); in
 * its place, the reminder to write down together what the two agree.
 */
export default function RequestAdoptionScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile, currentUser } = useAuth();
  const { t } = useLocale();
  const listingId = Number(route.params?.listingId);
  const headStart: AdoptionListingDto | undefined = route.params?.listing;
  const userId = currentUser?.id ?? 0;
  const enabled = !isProviderProfile && userId > 0 && Number.isFinite(listingId);
  const today = formatDateOnly(new Date());

  const listingRes = useResource<AdoptionListingDto | null>(
    ['adoption-listings', listingId, userId, 'request'],
    () =>
      getAdoptionListing(listingId).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }),
    { enabled, revalidate: false }
  );
  const user = useResource(['users', userId], () => getUser(userId), {
    enabled,
    revalidate: false,
  });
  const summary = useResource(['adoption-listings', 'summary', userId], getAdoptionSummary, {
    enabled,
  });
  const listing = listingRes.data === undefined ? headStart : (listingRes.data ?? undefined);
  const name = listing ? (listing.name ?? listing.title) : '';
  const foster = !!listing && isFosterListing(listing);
  const back = () => leaveTo('AdoptionListingDetail', { listingId });

  let body: React.ReactNode = null;
  if (isProviderProfile) {
    body = <MessageState icon="lock-closed-outline" message={t('adoption.blockProviderProfile')} />;
  } else if (listingRes.data === null) {
    body = (
      <MessageState
        icon="heart-dislike-outline"
        message={t('adoption.notAvailable')}
        action={{ label: t('adoption.seeOtherAnimals'), onPress: () => leaveTo('AdoptionList') }}
      />
    );
  } else if (!listing || user.isLoading || summary.isLoading) {
    body = listingRes.error ? (
      <MessageState
        icon="alert-circle-outline"
        tone="error"
        message={listingRes.error}
        action={{ label: t('adoption.refresh'), onPress: listingRes.refresh }}
      />
    ) : (
      <LoadingState />
    );
  } else {
    const cta = requestCtaOf(listing, {
      signedIn: true,
      isBusiness: false,
      isUnderage: isUnder18(user.data?.dateOfBirth, today),
      sentOpenTowardCap: summary.data?.sentOpenTowardCap ?? null,
      maxOpenRequests: summary.data?.maxOpenRequests ?? null,
      today,
    });
    const backToListing = { label: t('adoption.backToListing', { name }), onPress: back };
    if (cta.kind === 'owner') {
      body = (
        <MessageState
          icon="paw-outline"
          message={t('adoption.ownListing')}
          action={backToListing}
        />
      );
    } else if (cta.kind === 'viewRequest') {
      body = (
        <MessageState
          icon="mail-open-outline"
          message={t(foster ? 'adoption.alreadyOffered' : 'adoption.alreadyRequested', { name })}
          action={{
            label: t('adoption.viewMyRequest'),
            onPress: () =>
              navigation.replace('AdoptionRequestDetail', { requestId: cta.requestId }),
          }}
        />
      );
    } else if (cta.kind === 'disabled' || cta.kind === 'hidden') {
      body = (
        <MessageState
          icon="lock-closed-outline"
          message={t(cta.reason, {
            name,
            giver: listing.listedBy?.displayName ?? t('community.deletedMember'),
          })}
          action={backToListing}
        />
      );
    }
  }

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={
        listing
          ? t(foster ? 'adoption.offerTitle' : 'adoption.requestTitle', { name })
          : t('adoption.requestPageTitle')
      }
      headerSubtitle={listing?.city}>
      {body ??
        (listing ? (
          <RequestForm
            listing={listing}
            user={user.data ?? null}
            today={today}
            onSent={(requestId, request) =>
              navigation.replace('AdoptionRequestDetail', { requestId, request })
            }
            onRuleChanged={() => {
              listingRes.refresh();
              summary.refresh();
            }}
          />
        ) : null)}
    </ScreenLayout>
  );
}

/** The adoption texts that say "the giver", and their foster versions that say "the lister". */
const FOSTER_ERROR_KEYS: Partial<Record<TranslationKey, TranslationKey>> = {
  'adoption.errContactChoose': 'adoption.errContactChooseFoster',
  'adoption.errContactFormat': 'adoption.errContactFormatFoster',
  'adoption.errOtherPetsDetails': 'adoption.errOtherPetsDetailsFoster',
};

type FormProps = {
  listing: AdoptionListingDto;
  user: UserDto | null;
  today: string;
  onSent: (requestId: number, request: unknown) => void;
  onRuleChanged: () => void;
};

function RequestForm({ listing, user, today, onSent, onRuleChanged }: FormProps) {
  const locale = useLocale();
  const { t, tEnum, tPlural } = locale;
  const { showError, showSuccess } = useToast();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const gutter = usePageGutter();
  const agreement = useAdoptionAgreementInfo();
  const scrollRef = useRef<ScrollView>(null);
  const initial = useMemo(() => requestFormFromUser(user), [user]);
  const [values, setValues] = useState<RequestFormValues>(initial);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [legal, setLegal] = useState<LegalDoc | null>(null);
  // The server's word on a field (the content filter, contact details), until the field changes.
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const gate = useCommunityGuidelinesGate();
  const set = <K extends keyof RequestFormValues>(key: K, value: RequestFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setServerErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
  };

  const name = listing.name ?? listing.title;
  const giver = listing.listedBy?.displayName ?? t('community.deletedMember');
  const foster = isFosterListing(listing);
  const consentShown = isAgreementConsentRequired(agreement.data);
  const options: RequestFormOptions = { consentShown, user, foster };
  const allErrors = validateRequest(values, options);
  const errors = attempted ? allErrors : {};
  // A foster offer names "the lister", not "the giver", where the adoption texts do.
  const errorText = (key: TranslationKey) =>
    t((foster && FOSTER_ERROR_KEYS[key]) || key, { giver, name });
  const err = (field: RequestField) =>
    errors[field] ? errorText(errors[field]!) : serverErrors[field] || undefined;
  const issues = (Object.keys(errors) as RequestField[]).map((field) => ({
    message: errorText(errors[field]!),
  }));

  const send = async () => {
    setAttempted(true);
    if (Object.keys(allErrors).length > 0) {
      showError(t('adoption.fixFields'));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // The Community guidelines, before a member's first post (FE-A7).
    if (!(await gate.ensureAccepted())) return;
    setSubmitting(true);
    try {
      const created = await createAdoptionRequest(toRequestWrite(values, listing.id, options));
      showSuccess(t(foster ? 'adoption.offerSent' : 'adoption.requestSent', { giver }));
      onSent(created.id, created);
    } catch (error) {
      showError(getErrorMessage(error, t('adoption.requestFailed')));
      if (error instanceof ApiError && error.status === 422) {
        // The agreement may have been published while the form was open: show its consent.
        agreement.refresh();
        setServerErrors(serverFieldErrors(error));
        if (needsGuidelines(error)) void gate.reopen();
        if (
          error.hasCode('Adoption_AlreadyRequested') ||
          error.hasCode('Adoption_NotAccepting') ||
          error.hasCode('Adoption_RequestCap')
        ) {
          onRuleChanged();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heading = (key: TranslationKey) => (
    <Text
      style={{ fontSize: 16, fontWeight: '700', color: hex.text, marginTop: 8, marginBottom: 12 }}
      accessibilityRole="header">
      {t(key)}
    </Text>
  );
  const text = (
    key: 'message' | 'city' | 'otherPetsDetails' | 'experience',
    label: string,
    opts: {
      max: number;
      required?: boolean;
      multiline?: boolean;
      placeholder?: string;
      hint?: string;
      counter?: boolean;
    }
  ) => (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
        {label}
        {opts.required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={values[key]}
        onChangeText={(v) => set(key, v)}
        maxLength={opts.max}
        placeholder={opts.placeholder}
        placeholderTextColor={placeholderColor}
        multiline={opts.multiline}
        numberOfLines={opts.multiline ? 4 : undefined}
        textAlignVertical={opts.multiline ? 'top' : undefined}
        style={opts.multiline ? { minHeight: 100 } : undefined}
        className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${err(key) ? 'border-red-500' : borderColor}`}
      />
      {opts.counter ? (
        <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
          {t('adoption.charCount', { n: values[key].length, max: opts.max })}
        </Text>
      ) : null}
      {opts.hint && !err(key) ? (
        <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 4 }}>{opts.hint}</Text>
      ) : null}
      {err(key) ? (
        <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
          {err(key)}
        </Text>
      ) : null}
    </View>
  );
  const yesNo = (
    key: 'isRenting' | 'landlordAllowsPets' | 'hasChildren' | 'hasOtherPets',
    label: string
  ) => (
    <ChoiceChips<boolean>
      label={label}
      required
      options={[
        { value: true, label: t('adoption.triYes') },
        { value: false, label: t('adoption.triNo') },
      ]}
      value={values[key]}
      onChange={(v) => set(key, v)}
      error={err(key)}
    />
  );
  const note = (
    value: string,
    icon: 'shield-checkmark-outline' | 'eye-outline' | 'document-text-outline'
  ) => (
    <View
      style={{
        flexDirection: 'row',
        padding: 12,
        borderRadius: 12,
        marginBottom: 12,
        backgroundColor: hex.inputBg,
      }}>
      <Ionicons name={icon} size={18} color={hex.subtext} />
      <Text style={{ flex: 1, marginLeft: 8, fontSize: 13, color: hex.text }}>{value}</Text>
    </View>
  );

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
        <View style={{ marginBottom: 16 }}>
          <RequestListingSummary card={toListingCard(listing)} asRequester />
          <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 6 }} numberOfLines={1}>
            {listingFacts(locale, listing, today).slice(2).join(' · ')}
          </Text>
        </View>

        {text('message', t(foster ? 'adoption.messageLabelFoster' : 'adoption.messageLabel'), {
          max: REQUEST_MESSAGE_MAX,
          required: true,
          multiline: true,
          placeholder: t(
            foster ? 'adoption.messagePlaceholderFoster' : 'adoption.messagePlaceholder',
            { name }
          ),
          hint: t('adoption.messageNoContacts', { giver }),
          counter: true,
        })}

        {foster ? (
          <View style={{ marginBottom: 16 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
              {t('adoption.fosterOfferWeeks', { name })}
              <Text style={{ color: '#EF4444' }}> *</Text>
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <TextInput
                accessibilityLabel={t('adoption.fosterOfferWeeks', { name })}
                value={values.fosterWeeks}
                onChangeText={(v) => set('fosterWeeks', v.replace(/[^\d]/g, '').slice(0, 2))}
                keyboardType="number-pad"
                maxLength={2}
                placeholder={listing.fosterWeeks ? String(listing.fosterWeeks) : '6'}
                placeholderTextColor={placeholderColor}
                style={{ width: 88 }}
                className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${err('fosterWeeks') ? 'border-red-500' : borderColor}`}
              />
              <Text style={{ color: hex.subtext, fontSize: 14 }}>
                {t('adoption.fosterWeeksSuffix')}
              </Text>
            </View>
            {err('fosterWeeks') ? (
              <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
                {err('fosterWeeks')}
              </Text>
            ) : listing.fosterWeeks ? (
              <Text style={{ fontSize: 12, color: hex.subtext, marginTop: 4 }}>
                {tPlural(listing.fosterWeeks, {
                  one: 'adoption.fosterOfferWeeksHintOne',
                  few: 'adoption.fosterOfferWeeksHintFew',
                  many: 'adoption.fosterOfferWeeksHint',
                })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {heading('adoption.homeSection')}
        {text('city', t('adoption.yourCity'), {
          max: REQUEST_CITY_MAX,
          required: true,
          placeholder: t('adoption.filterCityPlaceholder'),
        })}
        <ChoiceChips<number>
          label={t('adoption.housingType')}
          required
          options={Object.values(AdoptionHousingType).map((v) => ({
            value: v,
            label: tEnum('adoptionHousingType', v, ''),
          }))}
          value={values.housingType}
          onChange={(v) => set('housingType', v)}
          error={err('housingType')}
        />
        <ChoiceChips<number>
          label={t('adoption.yardType')}
          required
          options={Object.values(AdoptionYardType).map((v) => ({
            value: v,
            label: tEnum('adoptionYardType', v, ''),
          }))}
          value={values.yardType}
          onChange={(v) => set('yardType', v)}
          error={err('yardType')}
        />
        {yesNo('isRenting', t('adoption.isRenting'))}
        {values.isRenting ? yesNo('landlordAllowsPets', t('adoption.landlordAllowsPets')) : null}
        {yesNo('hasChildren', t('adoption.hasChildren'))}
        {yesNo('hasOtherPets', t('adoption.hasOtherPets'))}
        {values.hasOtherPets
          ? text('otherPetsDetails', t('adoption.otherPetsDetails', { giver }), {
              max: REQUEST_OTHER_PETS_MAX,
              required: true,
              multiline: true,
              counter: true,
            })
          : null}
        {text('experience', t('adoption.experience'), {
          max: REQUEST_EXPERIENCE_MAX,
          multiline: true,
          placeholder: t('adoption.experiencePlaceholder'),
          counter: true,
        })}
        <View style={{ marginBottom: 16 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
            {t('adoption.hoursAlone')}
            <Text style={{ color: '#EF4444' }}> *</Text>
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput
              accessibilityLabel={t('adoption.hoursAlone')}
              value={values.hoursAlone}
              onChangeText={(v) => set('hoursAlone', v.replace(/[^\d]/g, '').slice(0, 2))}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="4"
              placeholderTextColor={placeholderColor}
              style={{ width: 88 }}
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${err('hoursAlone') ? 'border-red-500' : borderColor}`}
            />
            <Text style={{ color: hex.subtext, fontSize: 14 }}>
              {t('adoption.hoursAloneSuffix')}
            </Text>
          </View>
          {err('hoursAlone') ? (
            <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
              {err('hoursAlone')}
            </Text>
          ) : null}
        </View>

        {heading('adoption.contactSection')}
        <ContactChoiceChips
          label={t(foster ? 'adoption.contactLabelFoster' : 'adoption.contactLabel')}
          hint={t(foster ? 'adoption.contactPrivacyNoteFoster' : 'adoption.contactPrivacyNote', {
            giver,
          })}
          user={user}
          value={values.contact}
          onChange={(contact) => set('contact', contact)}
          otherMax={REQUEST_CONTACT_MAX}
          otherPlaceholder={t('adoption.contactOtherPlaceholder')}
          error={err('contact')}
        />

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
        {/* The agreement's consent: the last confirmation, directly under the 18+ box. A foster
            offer has none: no fostering agreement exists (fostering.md §7 Q3). */}
        {foster ? null : (
          <View testID="request-consent-slot" style={{ marginTop: 8 }}>
            <AdoptionAgreementConsent
              checked={values.acceptsAgreement}
              onToggle={(next) => set('acceptsAgreement', next)}
              error={err('acceptsAgreement')}
            />
          </View>
        )}

        <View style={{ marginTop: 16 }}>
          {note(t('adoption.whatTheySee', { giver }), 'eye-outline')}
          {foster ? note(t('adoption.fosterAgreeNotice'), 'document-text-outline') : null}
          {note(
            t(foster ? 'adoption.safetyNoteFoster' : 'adoption.safetyNote'),
            'shield-checkmark-outline'
          )}
        </View>
        <Text style={{ fontSize: 13, color: hex.subtext, marginBottom: 8 }}>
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

        <FormIssues compact issues={issues} className="mb-3 mt-2" />
        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={send}
          style={{ opacity: submitting ? 0.7 : 1 }}
          className="mt-2 items-center rounded-2xl bg-brand-500 py-4">
          {submitting ? (
            <ActivityIndicator color={ON_BRAND_GREEN} />
          ) : (
            <Text className="text-lg font-bold text-brand-900">
              {t(foster ? 'adoption.sendOffer' : 'adoption.sendRequest')}
            </Text>
          )}
        </Pressable>
      </FormCard>
      <LegalDocumentModal doc={legal} onClose={() => setLegal(null)} />
      {gate.modal}
    </ScrollView>
  );
}
