import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useLocation } from '../../../hooks/useLocation';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import MapAddressPicker from '../../../components/shared/MapAddressPicker';
import { PersonalInfoStep, ServiceInfoStep, DocumentsStep } from '../components';
import type { CertificateEntry } from '../components/DocumentsStep';
import {
  applicationStepErrors,
  firstIncompleteStep,
  type ApplicationErrors,
  type ApplicationField,
} from '../applicationValidation';
import FormIssues, { type FormIssue } from '../../../components/shared/FormIssues';
import type { TranslationKey } from '../../../i18n';
import {
  createServiceProvider,
  AddressDto,
  PROVIDER_NAME_TAKEN,
} from '../../../services/service-providers';
import { getUser, UserDto } from '../../../services/users';
import { ApiError, getErrorMessage } from '../../../services/http';
import { addressLabel } from '../../../services/geocoding';
import { fileToDataUri } from '../../../services/files';
import LegalAgreement from '../../../components/shared/LegalAgreement';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';
import StepProgress from '../../../components/shared/StepProgress';
import { useResponsive } from '../../../hooks/useResponsive';
import { useFormBaseline, useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';

/** Each checked field's label on the form, for naming what is missing. */
const FIELD_LABELS: Record<ApplicationField, TranslationKey> = {
  fullName: 'partnerApplication.fullName',
  email: 'partnerApplication.emailAddress',
  phone: 'partnerApplication.phoneNumber',
  streetAddress: 'partnerApplication.streetAddress',
  city: 'partnerApplication.city',
  zipCode: 'partnerApplication.zipCode',
  serviceTypes: 'partnerApplication.serviceTypesLabel',
  yearsOfExperience: 'partnerApplication.yearsOfExperience',
  aboutYou: 'partnerApplication.aboutMe',
  motivation: 'partnerApplication.motivation',
  profilePhoto: 'partnerApplication.profilePhoto',
  governmentIdFront: 'partnerApplication.governmentId',
};

export default function PartnerApplicationScreen() {
  const gutter = usePageGutter();
  const { isWebLayout } = useResponsive();
  const navigation = useNavigation();
  const {
    isDarkMode,
    bgColor,
    cardBg,
    textColor,
    subtextColor,
    inputBg,
    inputText,
    borderColor,
    placeholderColor,
  } = useThemeColors();
  const { currentUser } = useAuth();
  const { showError } = useToast();
  const { t } = useLocale();
  const location = useLocation();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addressPickerVisible, setAddressPickerVisible] = useState(false);
  // Full account record (phone + address live here, not on currentUser) — fetched
  // once so the "Use my account details" button can prefill the form.
  const [accountUser, setAccountUser] = useState<UserDto | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profilePhotoFileName, setProfilePhotoFileName] = useState<string | undefined>(undefined);
  const [governmentIdFront, setGovernmentIdFront] = useState<string | null>(null);
  const [governmentIdFrontFileName, setGovernmentIdFrontFileName] = useState<string | undefined>(
    undefined
  );
  const [governmentIdBack, setGovernmentIdBack] = useState<string | null>(null);
  const [governmentIdBackFileName, setGovernmentIdBackFileName] = useState<string | undefined>(
    undefined
  );
  const [certificates, setCertificates] = useState<CertificateEntry[]>([]);
  const [petPhotos, setPetPhotos] = useState<(string | null)[]>([null, null, null]);
  const [petPhotoFileNames, setPetPhotoFileNames] = useState<(string | undefined)[]>([
    undefined,
    undefined,
    undefined,
  ]);

  const [businessNameError, setBusinessNameError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [formData, setFormData] = useState({
    fullName: '',
    businessName: '',
    email: '',
    phone: '',
    country: '',
    streetAddress: '',
    city: '',
    zipCode: '',
    // ServiceProviderType values from /enums — none until picked, so an unanswered
    // required field can't silently submit as Sitter (0).
    serviceTypes: [] as number[],
    yearsOfExperience: '',
    aboutYou: '',
    motivation: '',
  });

  // A taken-name error describes the name as it was; editing either name clears it.
  useEffect(() => {
    setBusinessNameError('');
  }, [formData.businessName, formData.fullName]);

  // Fetch the full account record once (currentUser only carries name/email —
  // phone and address come from getUser) to back the prefill button.
  useEffect(() => {
    let cancelled = false;
    if (!currentUser?.id) return;
    (async () => {
      try {
        const u = await getUser(currentUser.id);
        if (!cancelled) setAccountUser(u);
      } catch {
        // Non-fatal: prefill just falls back to the currentUser name/email.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  // Prefill the personal-info fields from whatever the account already has.
  // Only fills blanks/over-writes with real values, so it won't wipe edits with empties.
  // The address is deliberately NOT copied: left empty, the partner's page uses the account
  // address itself (and follows it when it changes), where a copy would be a separate business
  // address frozen at today's value.
  const prefillFromAccount = () => {
    const u = accountUser;
    const fullName = [u?.firstName ?? currentUser?.firstName, u?.lastName ?? currentUser?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    setFormData((prev) => ({
      ...prev,
      fullName: fullName || prev.fullName,
      email: u?.email ?? currentUser?.email ?? prev.email,
      phone: u?.phone || prev.phone,
    }));
  };
  const accountAddressLabel = accountUser?.address ? addressLabel(accountUser.address) : null;

  // Fill the address fields from a pin dropped on the map. The map returns a full
  // AddressDto, so street/city/ZIP are all populated (city/ZIP stay editable below).
  const onSelectAddressFromMap = (picked: AddressDto) => {
    setFormData((prev) => ({
      ...prev,
      streetAddress: picked.line1 || prev.streetAddress,
      city: picked.city || prev.city,
      zipCode: picked.postalCode || prev.zipCode,
    }));
  };

  const pickImage = async (type: 'profile') => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('partnerApplication.permissionDocsMsg'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      setProfilePhoto(uri);
      setProfilePhotoFileName(asset.fileName ?? undefined);
    }
  };

  // Government ID uses ImagePicker (images only — same pattern as pet photos)
  const pickDocument = async (type: 'governmentIdFront' | 'governmentIdBack' | 'certificate') => {
    if (type === 'certificate') {
      // Certificates may be PDFs — use DocumentPicker
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const fileName = asset.name ?? undefined;
      let uri = asset.uri;

      // On web DocumentPicker exposes the native File object — read it directly
      // with FileReader, same way ImagePicker base64 works. No network request.
      if (Platform.OS === 'web') {
        const webFile = (asset as any).file as File | undefined;
        if (webFile) uri = await fileToDataUri(webFile);
      }

      setCertificates((prev) => [
        ...prev,
        { uri, fileName, issuer: '', issuedDate: '', expiresDate: '' },
      ]);
      return;
    }

    // Government ID photos are always images — use ImagePicker with base64
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('partnerApplication.permissionDocsMsg'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      const fileName = asset.fileName ?? undefined;

      if (type === 'governmentIdFront') {
        setGovernmentIdFront(uri);
        setGovernmentIdFrontFileName(fileName);
      } else {
        setGovernmentIdBack(uri);
        setGovernmentIdBackFileName(fileName);
      }
    }
  };

  const pickPetPhoto = async (slotIndex: number) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('partnerApplication.permissionPhotosMsg'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      setPetPhotos((prev) => prev.map((p, i) => (i === slotIndex ? uri : p)));
      setPetPhotoFileNames((prev) =>
        prev.map((n, i) => (i === slotIndex ? (asset.fileName ?? undefined) : n))
      );
    }
  };

  const onUpdateCertificate = (
    index: number,
    field: 'issuer' | 'issuedDate' | 'expiresDate',
    value: string
  ) => {
    setCertificates((prev) => prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const removeCertificate = (index: number) => {
    setCertificates((prev) => prev.filter((_, i) => i !== index));
  };

  const totalSteps = 3;

  // Back goes to the step before, and leaving asks while anything is filled in: Back used to
  // leave from any step and drop the whole application (review 2026-12-16, T23).
  const previousStep = step > 1 ? () => setStep(step - 1) : null;
  const { dirty } = useFormBaseline({
    formData,
    profilePhoto,
    governmentIdFront,
    governmentIdBack,
    certificates,
    petPhotos,
    acceptedTerms,
  });
  const { release } = useUnsavedChangesGuard(dirty, { previousStep });

  const themeProps = {
    isDarkMode,
    textColor,
    subtextColor,
    inputBg,
    inputText,
    borderColor,
    placeholderColor,
    cardBg,
  };

  // A step's missing fields are outlined once Continue has been tried on it, and clear as they
  // are filled. Each step is checked before the next opens (applicationValidation.ts); the service
  // type among them, since the provider is created AS that type and nothing later corrects it.
  const validationExtras = {
    addressRequired: !accountAddressLabel,
    profilePhoto,
    governmentIdFront,
  };
  const [attemptedSteps, setAttemptedSteps] = useState<number[]>([]);
  const stepErrors = (s: number) =>
    attemptedSteps.includes(s) ? applicationStepErrors(s, formData, validationExtras) : {};
  // The missing fields by name, beside Continue and in the toast: "fill in the highlighted
  // fields" left the reader hunting for the outline, often above the fold.
  const issuesFrom = (errors: ApplicationErrors): FormIssue[] =>
    (Object.keys(errors) as ApplicationField[]).map((field) => ({
      label: t(FIELD_LABELS[field]),
      message: t(errors[field] as TranslationKey),
    }));
  const blockStep = (s: number) => {
    setAttemptedSteps((prev) => (prev.includes(s) ? prev : [...prev, s]));
    setStep(s);
    const missing = issuesFrom(applicationStepErrors(s, formData, validationExtras));
    showError(
      missing.length > 0
        ? `${t('common.toContinue')} ${missing.map((m) => m.label).join(', ')}`
        : t('partnerApplication.fixHighlighted')
    );
  };

  const handleContinue = async () => {
    if (Object.keys(applicationStepErrors(step, formData, validationExtras)).length > 0) {
      blockStep(step);
      return;
    }

    if (step < totalSteps) {
      setStep(step + 1);
      return;
    }

    // Safety net for a step left incomplete (Back after an edit): never submit a half-filled
    // application, and never fall back to a default service type.
    const incomplete = firstIncompleteStep(formData, validationExtras);
    if (incomplete !== null || formData.serviceTypes.length === 0) {
      blockStep(incomplete ?? 2);
      return;
    }

    if (!acceptedTerms) {
      setTermsError(t('legal.partnerAgreeRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      const governmentIdFiles: { uri: string; fileName?: string; isFront: boolean }[] = [
        ...(governmentIdFront
          ? [{ uri: governmentIdFront, fileName: governmentIdFrontFileName, isFront: true }]
          : []),
        ...(governmentIdBack
          ? [{ uri: governmentIdBack, fileName: governmentIdBackFileName, isFront: false }]
          : []),
      ];
      const certificateFiles: {
        uri: string;
        fileName?: string;
        certName?: string;
        issuer?: string;
        issuedDate?: string;
        expiresDate?: string;
      }[] = certificates.map((c) => ({
        uri: c.uri,
        fileName: c.fileName,
        certName: c.fileName ?? t('partnerApplication.certificate'),
        issuer: c.issuer,
        issuedDate: c.issuedDate,
        expiresDate: c.expiresDate,
      }));
      const petPhotoFiles = petPhotos
        .map((uri, i) => (uri ? { uri, fileName: petPhotoFileNames[i] } : null))
        .filter(Boolean) as { uri: string; fileName?: string }[];
      await createServiceProvider({
        ...formData,
        profilePhoto: profilePhoto ? { uri: profilePhoto, fileName: profilePhotoFileName } : null,
        petPhotoFiles,
        governmentIdFiles,
        certificateFiles,
        userId: currentUser?.id ?? 0,
      });
      // Application Submitted resets the stack, which removes this form: it is sent now.
      release();
      (navigation as any).navigate('ApplicationSubmitted');
    } catch (error) {
      // The name customers would see is another partner's: back to step 1, where Business name is.
      if (error instanceof ApiError && error.hasCode(PROVIDER_NAME_TAKEN)) {
        setBusinessNameError(error.message);
        setStep(1);
        return;
      }
      showError(getErrorMessage(error, t('partnerApplication.submitFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  const actions = (
    <View>
      {/* On a phone this sits in the pinned footer, where a list would cover the form. */}
      <FormIssues issues={issuesFrom(stepErrors(step))} compact={!isWebLayout} className="mb-3" />
      <TouchableOpacity
        accessibilityRole="button"
        disabled={isSubmitting}
        onPress={handleContinue}
        className="items-center rounded-2xl bg-brand-500 py-4"
        style={{ opacity: isSubmitting ? 0.7 : 1 }}>
        {isSubmitting ? (
          <ActivityIndicator color={ON_BRAND_GREEN} />
        ) : (
          <Text className="text-lg font-bold text-brand-900">
            {step === totalSteps
              ? t('partnerApplication.submitApplication')
              : t('partnerApplication.continue')}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={previousStep ?? undefined}
      headerTitle={t('partnerApplication.title')}
      contentBg={bgColor}
      headerChildren={<StepProgress step={step} total={totalSteps} />}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 24,
          // The phone's action bar sits below the scroll; the web one is inside it, after the form.
          paddingBottom: isWebLayout ? 40 : 100,
          paddingHorizontal: gutter.value,
        }}>
        {step === 1 && (
          <PersonalInfoStep
            formData={formData}
            setFormData={setFormData}
            onPrefill={currentUser ? prefillFromAccount : undefined}
            businessNameError={businessNameError}
            onOpenAddressMap={() => setAddressPickerVisible(true)}
            accountAddressLabel={accountAddressLabel}
            // Enter from the step's last field does what Continue does, guards included.
            onContinue={handleContinue}
            errors={stepErrors(1)}
            {...themeProps}
          />
        )}

        {step === 2 && (
          <ServiceInfoStep
            formData={formData}
            setFormData={setFormData}
            onContinue={handleContinue}
            errors={stepErrors(2)}
            {...themeProps}
          />
        )}

        {step === 3 && (
          <DocumentsStep
            profilePhoto={profilePhoto}
            petPhotos={petPhotos}
            governmentIdFront={governmentIdFront}
            governmentIdBack={governmentIdBack}
            certificates={certificates}
            pickImage={pickImage}
            pickPetPhoto={pickPetPhoto}
            pickDocument={pickDocument}
            onRemoveCertificate={removeCertificate}
            onUpdateCertificate={onUpdateCertificate}
            errors={stepErrors(3)}
            {...themeProps}
          />
        )}
        {/* The partner obligations live in the Terms; agreeing is part of applying. */}
        {step === 3 && (
          <LegalAgreement
            docs="terms"
            prefixKey="legal.partnerAgree"
            checked={acceptedTerms}
            onToggle={(next) => {
              setAcceptedTerms(next);
              if (next) setTermsError('');
            }}
            error={termsError}
            className="mt-6"
          />
        )}
        {isWebLayout && <View className="mt-6">{actions}</View>}
      </ScrollView>

      {/* Phone: pinned under the form. On the web design it follows the form inside the scroll —
          see AdminAddPartnerScreen. */}
      {!isWebLayout && (
        <View className={`${cardBg} border-t ${borderColor} ${gutter.px} py-4`}>{actions}</View>
      )}

      {/* Map picker for the street address — opens on the user's current location */}
      {addressPickerVisible && (
        <MapAddressPicker
          visible
          // This form keeps only the street, city and postcode; the business profile asks the rest.
          askDetails={false}
          title={t('account.yourAddress')}
          initialRegion={{ latitude: location.latitude, longitude: location.longitude }}
          isDarkMode={isDarkMode}
          onClose={() => setAddressPickerVisible(false)}
          onSelect={(picked) => onSelectAddressFromMap(picked)}
        />
      )}
    </ScreenLayout>
  );
}
