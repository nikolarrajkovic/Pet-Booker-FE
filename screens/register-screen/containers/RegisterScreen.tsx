import React, { useState } from 'react';
import { Text, View, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useLocale } from '../../../context/LocaleContext';
import Button from '../../../components/shared/Button';
import DatePicker from '../../../components/shared/DatePicker';
import PhoneInput from '../../../components/shared/PhoneInput';
import { holdSignUpPassword, registerUser } from '../../../services/auth';
import LegalAgreement from '../../../components/shared/LegalAgreement';
import FormIssues, { type FormIssue } from '../../../components/shared/FormIssues';
import { LEGAL_VERSION } from '../../../services/legal';
import { ApiError } from '../../../services/http';
import AuthLayout from '../../../components/layout/AuthLayout';
import { formatBirthDate } from '../../../i18n/dates';
import { formatDateOnly } from '../../../services/date-only';
import Avatar from '../../../components/shared/Avatar';
import MapAddressPicker from '../../../components/shared/MapAddressPicker';
import { AddressDto } from '../../../services/service-providers';
import { addressWithDetails } from '../../../services/geocoding';
import { showAlert } from '../../../services/alert';
import { DEFAULT_LOCATION } from '../../../hooks/useLocation';
import { useFormBaseline, useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';
import { savePendingProfile, type PendingPhoto } from '../../../services/pending-profile';

type RootStackParamList = {
  Login: { email?: string } | undefined;
  Register: undefined;
  VerifyEmail: { email: string; resend?: boolean };
  ForgotPassword: undefined;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

// ─── Validators (return a translation key or '' when valid) ─────────────────────
// Mirrors AuthApi's UsernameRegex exactly — `^[A-Za-z](?!.*[_.]{2})[A-Za-z0-9._]{2,19}$`.
// Keep the two in lock-step: the old client pattern dropped `_` (so a username the server
// accepts was rejected here) and allowed consecutive separators like `a..b` (so one the server
// rejects got through to a raw 400).
function validateUsername(v: string) {
  if (!v.trim()) return 'register.errUsernameRequired';
  if (!/^[A-Za-z](?!.*[_.]{2})[A-Za-z0-9._]{2,19}$/.test(v.trim()))
    return 'register.errUsernameInvalid';
  return '';
}

function validateEmail(v: string) {
  if (!v.trim()) return 'register.errEmailRequired';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return 'register.errEmailInvalid';
  return '';
}

function validateName(v: string) {
  if (!v.trim()) return 'register.errNameRequired';
  if (!/^[A-Za-zČĆŽŠĐčćžšđ-]{2,50}$/.test(v.trim())) return 'register.errNameInvalid';
  return '';
}

function validatePhone(v: string) {
  if (!v.trim()) return 'register.errPhoneRequired';
  // Country-agnostic: a "+" dial code followed by 6–14 national digits
  // (spaces allowed). The dial code + flag come from the PhoneInput picker.
  const digits = v.replace(/[^\d]/g, '');
  if (!v.trim().startsWith('+') || digits.length < 8 || digits.length > 15)
    return 'register.errPhoneInvalid';
  return '';
}

function validatePassword(v: string) {
  if (!v) return 'register.errPasswordRequired';
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(v))
    return 'register.errPasswordInvalid';
  return '';
}

function validateConfirmPassword(v: string, pw: string) {
  if (!v) return 'register.errConfirmRequired';
  if (v !== pw) return 'register.errPasswordsNoMatch';
  return '';
}

function validateAddress(a: AddressDto | null) {
  return a?.line1?.trim() || a?.city?.trim() ? '' : 'register.errAddressRequired';
}

function validateDateOfBirth(d: Date | null) {
  if (!d) return 'register.errDobRequired';
  const today = new Date();
  const age =
    today.getFullYear() -
    d.getFullYear() -
    (today < new Date(today.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
  // The Terms of Service (§2) and the API both say 18; this asked for 13 until 2026-11-13.
  if (age < 18) return 'register.errAgeMin';
  if (age > 120) return 'register.errDobInvalid';
  return '';
}

// ─── Password strength (labelKey resolved by the caller via t()) ────────────────
function getPasswordStrength(pwd: string) {
  if (!pwd) return null;
  const score = [
    /[a-z]/.test(pwd),
    /[A-Z]/.test(pwd),
    /\d/.test(pwd),
    /[^A-Za-z0-9]/.test(pwd),
    pwd.length >= 8,
  ].filter(Boolean).length;
  if (score <= 2) return { labelKey: 'register.strengthWeak', color: '#EF4444', flex: 1 / 3 };
  if (score <= 3) return { labelKey: 'register.strengthMedium', color: '#F59E0B', flex: 2 / 3 };
  return { labelKey: 'register.strengthStrong', color: '#00A85A', flex: 1 };
}

export default function RegisterScreen() {
  const { isDarkMode, textColor, subtextColor, linkText, hex } = useThemeColors();
  const { t } = useLocale();
  const navigation = useNavigation<NavigationProp>();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('+381');
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [showDobPicker, setShowDobPicker] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [emailInUse, setEmailInUse] = useState(false);
  // The home address (required) goes with the registration and the server holds it until the
  // profile exists. The profile photo (optional) needs a signed-in account to upload, so it waits
  // on the device until the first sign-in (services/pending-profile.ts).
  const [address, setAddress] = useState<AddressDto | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [photo, setPhoto] = useState<PendingPhoto | null>(null);

  // ─── Theme ────────────────────────────────────────────────────────────────
  const inputBg = isDarkMode ? '#243447' : '#ffffff';
  const inputTextColor = isDarkMode ? '#ffffff' : '#111827';
  const defaultBorder = isDarkMode ? '#374151' : '#E5E7EB';
  const placeholderColor = '#9CA3AF';

  // ─── Computed errors ──────────────────────────────────────────────────────
  const errors = {
    username: validateUsername(username),
    email: validateEmail(email),
    firstName: validateName(firstName),
    lastName: validateName(lastName),
    phone: validatePhone(phone),
    dateOfBirth: validateDateOfBirth(dateOfBirth),
    address: validateAddress(address),
    password: validatePassword(password),
    confirmPassword: validateConfirmPassword(confirmPassword, password),
  };

  const isFormValid = Object.values(errors).every((e) => e === '');

  const borderFor = (field: keyof typeof errors) => {
    if (!touched[field]) return defaultBorder;
    return errors[field] ? '#EF4444' : '#00A85A';
  };

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const touch = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }));

  // Ten fields and an address: Back asks before they are lost (review 2026-12-16, T23).
  const { dirty } = useFormBaseline({
    username,
    email,
    firstName,
    lastName,
    phone,
    dateOfBirth,
    password,
    confirmPassword,
    address,
    photo,
    acceptedTerms,
  });
  const { release } = useUnsavedChangesGuard(dirty);

  // What still stops the sign-up, listed above the button once it has been pressed: the fields
  // mark themselves in red, but on this long form the one at fault was usually scrolled out of
  // view, so Create Account looked like it did nothing. Clears itself as each one is fixed.
  const [attempted, setAttempted] = useState(false);
  const fieldLabels: Record<keyof typeof errors, string> = {
    username: t('register.username'),
    email: t('register.email'),
    firstName: t('register.firstName'),
    lastName: t('register.lastName'),
    phone: t('register.phoneNumber'),
    dateOfBirth: t('register.dateOfBirth'),
    address: t('register.homeAddress'),
    password: t('register.password'),
    confirmPassword: t('register.confirmPassword'),
  };
  const issues: FormIssue[] = attempted
    ? [
        ...(Object.keys(errors) as (keyof typeof errors)[])
          .filter((field) => errors[field])
          .map((field) => ({
            label: fieldLabels[field].replace(/\s*\*$/, ''),
            message: t(errors[field] as any),
          })),
        ...(acceptedTerms ? [] : [{ message: t('legal.agreeRequired') }]),
      ]
    : [];

  // ─── Submit ───────────────────────────────────────────────────────────────
  const handleRegister = async () => {
    setAttempted(true);
    setTouched({
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      dateOfBirth: true,
      address: true,
      password: true,
      confirmPassword: true,
    });
    if (!isFormValid) return;
    if (!acceptedTerms) {
      setTermsError(t('legal.agreeRequired'));
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError('');
      await registerUser({
        acceptedTermsVersion: LEGAL_VERSION,
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userName: username.trim(),
        phone: phone.trim(),
        dateOfBirth: formatDateOnly(dateOfBirth!),
        address: address!,
      });
      if (photo) await savePendingProfile(email, { photo });
      holdSignUpPassword(email, password);
      // Verify Email ends by resetting to Sign in, which removes this form: it is sent now.
      release();
      navigation.navigate('VerifyEmail', { email: email.trim() });
    } catch (error) {
      const message = error instanceof Error ? error.message : t('register.registrationFailed');
      setSubmitError(message);
      // Only a confirmed account holds an email now (a sign-up nobody finished is replaced by
      // this one), so the way on is signing in, or resetting a forgotten password.
      setEmailInUse(error instanceof ApiError && error.code === 'Auth_EmailInUse');
    } finally {
      setIsSubmitting(false);
    }
  };

  const strength = getPasswordStrength(password);

  const pickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('account.permissionPhotoMsg'));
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
      // The photo waits on the device until the account exists, so it needs an address that lasts:
      // a browser hands back a `blob:` URL that dies with the page, so there it travels as a data
      // URI; a phone's file URI lasts, and is small enough for secure storage.
      const lasting = !asset.uri.startsWith('blob:');
      setPhoto({
        uri:
          lasting || !asset.base64
            ? asset.uri
            : `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`,
        fileName: asset.fileName ?? undefined,
        mimeType: asset.mimeType ?? undefined,
      });
    }
  };

  const inputStyle = (field: keyof typeof errors) => ({
    backgroundColor: inputBg,
    color: inputTextColor,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: borderFor(field),
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
  });

  // Enter walks the form and registers from the last field. Phone number and date of birth are
  // not in the chain: the first is its own composite control and the second opens a picker, so
  // neither is a plain text field Enter can move through.
  const form = useFormChain(
    ['username', 'email', 'firstName', 'lastName', 'password', 'confirmPassword'],
    handleRegister
  );

  return (
    <AuthLayout title={t('login.appName')} subtitle={t('register.subtitle')}>
      {/* Profile photo — optional */}
      <View className="mb-5 flex-row items-center">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={photo ? t('register.changePhoto') : t('register.addPhoto')}
          onPress={pickPhoto}>
          <Avatar
            uri={photo?.uri}
            name={firstName}
            size={72}
            placeholderClassName={isDarkMode ? 'bg-[#243447]' : 'bg-brand-100'}
            textClassName={`text-2xl font-bold ${linkText}`}
          />
          <View className="absolute -bottom-1 -right-1 h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-brand-500">
            <Ionicons name="camera" size={14} color={ON_BRAND_GREEN} />
          </View>
        </TouchableOpacity>
        <View className="ml-4 flex-1">
          <View className="flex-row items-center">
            <Text className={`text-sm font-semibold ${textColor}`}>{t('register.photo')}</Text>
            <Text className={`ml-2 text-xs ${subtextColor}`}>{t('register.photoOptional')}</Text>
          </View>
          <View className="mt-1 flex-row items-center gap-4">
            <TouchableOpacity accessibilityRole="button" onPress={pickPhoto}>
              <Text className={`text-sm font-semibold ${linkText}`}>
                {photo ? t('register.changePhoto') : t('register.addPhoto')}
              </Text>
            </TouchableOpacity>
            {photo ? (
              <TouchableOpacity accessibilityRole="button" onPress={() => setPhoto(null)}>
                <Text className={`text-sm ${subtextColor}`}>{t('register.removePhoto')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>

      {/* Username */}
      <View className="mb-4">
        <View className="mb-1 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.username')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <Text className={`text-xs ${subtextColor} mb-2`}>{t('register.usernameHint')}</Text>
        <TextInput
          accessibilityLabel={t('register.username')}
          {...form.field('username')}
          value={username}
          onChangeText={(v) => {
            setUsername(v);
            touch('username');
          }}
          onBlur={() => touch('username')}
          placeholder={t('register.usernamePlaceholder')}
          autoCapitalize="none"
          style={inputStyle('username')}
          placeholderTextColor={placeholderColor}
        />
        {touched.username && errors.username ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.username as any)}</Text>
        ) : null}
      </View>

      {/* Email */}
      <View className="mb-4">
        <View className="mb-2 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.email')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <TextInput
          accessibilityLabel={t('register.email')}
          {...form.field('email')}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            touch('email');
          }}
          onBlur={() => touch('email')}
          placeholder={t('register.emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          style={inputStyle('email')}
          placeholderTextColor={placeholderColor}
        />
        {touched.email && errors.email ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.email as any)}</Text>
        ) : null}
      </View>

      {/* First Name + Last Name */}
      <View className="mb-4 flex-row gap-3">
        <View className="flex-1">
          <View className="mb-2 flex-row items-center">
            <Text className={`text-sm font-semibold ${textColor}`}>{t('register.firstName')}</Text>
            <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
          </View>
          <TextInput
            accessibilityLabel={t('register.firstName')}
            {...form.field('firstName')}
            value={firstName}
            onChangeText={(v) => {
              setFirstName(v);
              touch('firstName');
            }}
            onBlur={() => touch('firstName')}
            placeholder={t('register.firstNamePlaceholder')}
            style={inputStyle('firstName')}
            placeholderTextColor={placeholderColor}
          />
          {touched.firstName && errors.firstName ? (
            <Text className="mt-1 text-xs text-red-500">{t(errors.firstName as any)}</Text>
          ) : null}
        </View>
        <View className="flex-1">
          <View className="mb-2 flex-row items-center">
            <Text className={`text-sm font-semibold ${textColor}`}>{t('register.lastName')}</Text>
            <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
          </View>
          <TextInput
            accessibilityLabel={t('register.lastName')}
            {...form.field('lastName')}
            value={lastName}
            onChangeText={(v) => {
              setLastName(v);
              touch('lastName');
            }}
            onBlur={() => touch('lastName')}
            placeholder={t('register.lastNamePlaceholder')}
            style={inputStyle('lastName')}
            placeholderTextColor={placeholderColor}
          />
          {touched.lastName && errors.lastName ? (
            <Text className="mt-1 text-xs text-red-500">{t(errors.lastName as any)}</Text>
          ) : null}
        </View>
      </View>

      {/* Phone Number */}
      <View className="mb-4">
        <View className="mb-2 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.phoneNumber')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <PhoneInput
          label={t('register.phoneNumber')}
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            touch('phone');
          }}
          isDarkMode={isDarkMode}
          textColor={textColor}
          subtextColor={subtextColor}
          inputBg={inputBg === '#ffffff' ? 'bg-white' : 'bg-[#243447]'}
          inputText={textColor}
          borderColor={isDarkMode ? 'border-gray-700' : 'border-gray-200'}
          placeholderColor={placeholderColor}
          cardBg={isDarkMode ? 'bg-[#1a2332]' : 'bg-white'}
        />
        {touched.phone && errors.phone ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.phone as any)}</Text>
        ) : null}
      </View>

      {/* Date of Birth */}
      <View className="mb-4">
        <View className="mb-2 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.dateOfBirth')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => {
            setShowDobPicker((v) => !v);
            touch('dateOfBirth');
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: inputBg,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: touched.dateOfBirth
              ? errors.dateOfBirth
                ? '#EF4444'
                : '#00A85A'
              : defaultBorder,
            paddingHorizontal: 16,
            paddingVertical: 13,
          }}>
          <Ionicons name="calendar-outline" size={20} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
          <Text
            style={{
              marginLeft: 10,
              fontSize: 15,
              color: dateOfBirth ? inputTextColor : placeholderColor,
              flex: 1,
            }}>
            {dateOfBirth ? formatBirthDate(dateOfBirth) : t('register.dobPlaceholder')}
          </Text>
          <Ionicons
            name={showDobPicker ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={isDarkMode ? '#9CA3AF' : '#6B7280'}
          />
        </TouchableOpacity>
        {touched.dateOfBirth && errors.dateOfBirth ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.dateOfBirth as any)}</Text>
        ) : null}
        {showDobPicker && (
          <DatePicker
            value={dateOfBirth ?? new Date(2000, 0, 1)}
            maxDate={new Date()}
            isDarkMode={isDarkMode}
            onChange={(date) => {
              setDateOfBirth(date);
              touch('dateOfBirth');
              setShowDobPicker(false);
            }}
            onClose={() => setShowDobPicker(false)}
          />
        )}
      </View>

      {/* Home address — picked on a map */}
      <View className="mb-4">
        <View className="mb-1 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.homeAddress')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <Text className={`text-xs ${subtextColor} mb-2`}>{t('register.homeAddressHint')}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setPickerVisible(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: inputBg,
            borderRadius: 12,
            borderWidth: 2,
            borderColor: borderFor('address'),
            paddingHorizontal: 16,
            paddingVertical: 13,
          }}>
          <Ionicons name="location-outline" size={20} color="#00A85A" />
          <Text
            numberOfLines={2}
            style={{
              marginLeft: 10,
              fontSize: 15,
              color: address ? inputTextColor : placeholderColor,
              flex: 1,
            }}>
            {address ? addressWithDetails(address, t) : t('bookService.pickOnMap')}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={isDarkMode ? '#9CA3AF' : '#6B7280'} />
        </TouchableOpacity>
        {touched.address && errors.address ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.address as any)}</Text>
        ) : null}
      </View>

      {/* Password */}
      <View className="mb-2">
        <View className="mb-2 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>{t('register.password')}</Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <View>
          <TextInput
            accessibilityLabel={t('register.password')}
            {...form.field('password')}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              touch('password');
              if (touched.confirmPassword) touch('confirmPassword');
            }}
            onBlur={() => touch('password')}
            placeholder={t('register.passwordPlaceholder')}
            secureTextEntry={!showPassword}
            style={{ ...inputStyle('password'), paddingRight: 48 }}
            placeholderTextColor={placeholderColor}
          />
          <TouchableOpacity
            accessibilityLabel={showPassword ? t('common.hidePassword') : t('common.showPassword')}
            accessibilityRole="button"
            onPress={() => setShowPassword(!showPassword)}
            style={{ position: 'absolute', right: 16, top: 13 }}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={isDarkMode ? '#9CA3AF' : '#6B7280'}
            />
          </TouchableOpacity>
        </View>

        {/* Strength bar */}
        {password.length > 0 && strength && (
          <View style={{ marginTop: 8, marginBottom: 4 }}>
            <View
              style={{
                flexDirection: 'row',
                height: 4,
                backgroundColor: isDarkMode ? '#374151' : '#E5E7EB',
                borderRadius: 4,
                overflow: 'hidden',
              }}>
              <View
                style={{
                  flex: strength.flex,
                  backgroundColor: strength.color,
                  borderRadius: 4,
                }}
              />
            </View>
            <Text style={{ fontSize: 11, color: strength.color, marginTop: 3, fontWeight: '600' }}>
              {t(strength.labelKey as any)}
            </Text>
          </View>
        )}

        {/* Requirements checklist */}
        {(touched.password || password.length > 0) && (
          <View style={{ marginTop: 4, marginBottom: 8 }}>
            {[
              { key: 'register.reqUppercase', ok: /[A-Z]/.test(password) },
              { key: 'register.reqLowercase', ok: /[a-z]/.test(password) },
              { key: 'register.reqNumber', ok: /\d/.test(password) },
              { key: 'register.reqSpecial', ok: /[^A-Za-z0-9]/.test(password) },
              { key: 'register.reqMinLength', ok: password.length >= 8 },
            ].map((item) => (
              <View
                key={item.key}
                style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                <Ionicons
                  name={item.ok ? 'checkmark-circle' : 'ellipse-outline'}
                  size={13}
                  color={item.ok ? '#00A85A' : '#9CA3AF'}
                />
                <Text
                  style={{
                    fontSize: 11,
                    color: item.ok ? hex.link : '#9CA3AF',
                    marginLeft: 5,
                  }}>
                  {t(item.key as any)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Confirm Password */}
      <View className="mb-6">
        <View className="mb-2 flex-row items-center">
          <Text className={`text-sm font-semibold ${textColor}`}>
            {t('register.confirmPassword')}
          </Text>
          <Text className="ml-1 text-sm font-semibold text-red-500">*</Text>
        </View>
        <View>
          <TextInput
            accessibilityLabel={t('register.confirmPassword')}
            {...form.field('confirmPassword')}
            value={confirmPassword}
            onChangeText={(v) => {
              setConfirmPassword(v);
              touch('confirmPassword');
            }}
            onBlur={() => touch('confirmPassword')}
            placeholder={t('register.confirmPasswordPlaceholder')}
            secureTextEntry={!showConfirmPassword}
            style={{ ...inputStyle('confirmPassword'), paddingRight: 48 }}
            placeholderTextColor={placeholderColor}
          />
          <TouchableOpacity
            accessibilityLabel={
              showConfirmPassword ? t('common.hidePassword') : t('common.showPassword')
            }
            accessibilityRole="button"
            onPress={() => setShowConfirmPassword(!showConfirmPassword)}
            style={{ position: 'absolute', right: 16, top: 13 }}>
            <Ionicons
              name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={isDarkMode ? '#9CA3AF' : '#6B7280'}
            />
          </TouchableOpacity>
        </View>
        {touched.confirmPassword && errors.confirmPassword ? (
          <Text className="mt-1 text-xs text-red-500">{t(errors.confirmPassword as any)}</Text>
        ) : null}
      </View>

      {/* Above the button, where the eye already is: below it the message landed under the fold
          on a phone, and tapping Create Account appeared to do nothing. */}
      {submitError ? (
        <View className="mb-3">
          <Text className="text-center text-sm text-red-500">{submitError}</Text>
          {emailInUse ? (
            <View className="mt-1 flex-row flex-wrap justify-center">
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => navigation.navigate('Login', { email: email.trim() })}>
                <Text className={`text-sm font-semibold ${linkText}`}>
                  {t('register.emailTakenSignIn')}
                </Text>
              </TouchableOpacity>
              <Text className={`mx-2 text-sm ${subtextColor}`}>·</Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => navigation.navigate('ForgotPassword')}>
                <Text className={`text-sm font-semibold ${linkText}`}>
                  {t('register.emailTakenReset')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Agreement — required; the names open the documents (they were styled as links and
          did nothing). The version agreed to is recorded with the account. */}
      <LegalAgreement
        checked={acceptedTerms}
        onToggle={(next) => {
          setAcceptedTerms(next);
          if (next) setTermsError('');
        }}
        error={termsError}
        className="mb-4"
      />

      <FormIssues issues={issues} className="mb-4" />

      {/* Create Account Button */}
      <Button
        text={isSubmitting ? t('register.creatingAccount') : t('register.createAccount')}
        onPress={handleRegister}
        variant="primary"
        className="mb-4 rounded-2xl py-4"
        disabled={isSubmitting}
      />

      {/* Sign In Link */}
      <View className="flex-row justify-center">
        <Text className={`text-sm ${subtextColor}`}>{t('register.alreadyHaveAccount')}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Login')}>
          <Text className={`text-sm font-semibold ${linkText}`}>{t('register.signIn')}</Text>
        </TouchableOpacity>
      </View>

      {pickerVisible && (
        <MapAddressPicker
          visible
          title={t('register.homeAddress')}
          initialRegion={address?.location ?? DEFAULT_LOCATION}
          locateOnOpen={!address?.location}
          initialAddress={address}
          isDarkMode={isDarkMode}
          onClose={() => setPickerVisible(false)}
          onSelect={(picked) => {
            setAddress(picked);
            touch('address');
          }}
        />
      )}
    </AuthLayout>
  );
}
