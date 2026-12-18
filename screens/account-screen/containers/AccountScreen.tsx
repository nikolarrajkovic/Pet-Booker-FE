import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import Avatar from '../../../components/shared/Avatar';
import FormCard from '../../../components/shared/FormCard';
import MapAddressPicker from '../../../components/shared/MapAddressPicker';
import PhoneInput from '../../../components/shared/PhoneInput';
import { getUser, updateUser, UserDto } from '../../../services/users';
import { getErrorMessage } from '../../../services/http';
import { uploadFile } from '../../../services/files';
import { resolveImageUrl, AddressDto } from '../../../services/service-providers';
import { addressWithDetails } from '../../../services/geocoding';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { DEFAULT_LOCATION } from '../../../hooks/useLocation';

type PickedPhoto = { uri: string; fileName?: string; mimeType?: string };

/**
 * Where the address picker's map starts before it finds the device.
 *
 * The screen deliberately does NOT ask for the device position on mount: `useLocation()` fired
 * Android's location-permission prompt while the push animation from Profile was still running,
 * and the dialog's scrim greyed out the screen behind it — a dim no other Profile menu item
 * produced. The address picker opens on the saved address when it carries coordinates; only
 * without one does it recentre on the real position when it opens.
 */

export default function AccountScreen() {
  const gutter = usePageGutter();
  const { isWebLayout } = useResponsive();
  const { currentUser, refreshUser, isProviderProfile } = useAuth();
  const navigation = useNavigation<any>();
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
    linkText,
  } = useThemeColors();

  const { showError, showSuccess } = useToast();
  const { t } = useLocale();

  const [original, setOriginal] = useState<UserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(''); // read-only

  const [newPhoto, setNewPhoto] = useState<PickedPhoto | null>(null);

  const [address, setAddress] = useState<AddressDto | null>(null); // newly picked
  const [pickerVisible, setPickerVisible] = useState(false);

  // A managed partner's login has no user record: this form could neither load nor save. Their
  // editable profile is the business, so a link or bookmark to /account lands there instead.
  useEffect(() => {
    if (isProviderProfile) navigation.replace('BusinessProfile');
  }, [isProviderProfile, navigation]);

  // A change of email (its own screen) moves the session's address; the form follows it.
  useEffect(() => {
    if (currentUser?.email) setEmail(currentUser.email);
  }, [currentUser?.email]);

  // Load the full user record (id from auth/me) and prefill the form.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!currentUser?.id || isProviderProfile) {
        setIsLoading(false);
        return;
      }
      try {
        const u = await getUser(currentUser.id);
        if (cancelled) return;
        setOriginal(u);
        setFirstName(u.firstName ?? '');
        setLastName(u.lastName ?? '');
        setPhone(u.phone ?? '');
        setEmail(u.email ?? '');
      } catch (e) {
        if (!cancelled) setLoadError(getErrorMessage(e, t('account.loadFailed')));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, isProviderProfile, t]);

  const pickProfilePhoto = async () => {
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
      const uri = asset.base64
        ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      setNewPhoto({
        uri,
        fileName: asset.fileName ?? undefined,
        mimeType: asset.mimeType ?? undefined,
      });
    }
  };

  const handleSave = async () => {
    if (!original?.id) return;
    setIsSaving(true);
    try {
      // 1) Upload the new photo first; its src becomes the avatarUrl.
      let avatarUrl = original.avatarUrl ?? null;
      if (newPhoto) {
        const uploaded = await uploadFile(newPhoto.uri, newPhoto.fileName, newPhoto.mimeType);
        avatarUrl = uploaded.src;
      }

      // 2) Address goes INLINE in the user body — the backend creates + links it
      //    (verified live: returns the new addressId). id:0 signals "new".
      let addressId = original.addressId ?? null;
      let addressObj = original.address ?? null;
      if (address) {
        addressObj = { ...address, id: 0 };
        addressId = null;
      }

      // 3) PUT the full record (no PATCH endpoint) with all the new data in the
      //    body — this also preserves passwordHash/salt etc. returned by getUser.
      const updated = await updateUser({
        ...original,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim() || null,
        avatarUrl,
        addressId,
        address: addressObj,
      });
      setOriginal(updated);
      setNewPhoto(null);
      setAddress(null);
      await refreshUser();
      showSuccess(t('account.saved'));
    } catch (e) {
      showError(getErrorMessage(e, t('account.saveFailed')));
    } finally {
      setIsSaving(false);
    }
  };

  // First -> last -> save. Email is read-only and phone is a composite control, so neither joins
  // the chain — Enter would land on a field the user cannot type in.
  const form = useFormChain(['firstName', 'lastName'], handleSave);

  // The freshly-picked photo, else the saved avatar. Avatar falls back to the initial itself.
  const avatarUri = newPhoto?.uri || resolveImageUrl(original?.avatarUrl);

  const currentAddress = address ?? original?.address ?? null;

  if (isLoading) {
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        headerTitle={t('account.title')}
        contentBg={bgColor}>
        <View className="flex-1 items-center justify-center py-20">
          <ActivityIndicator size="large" color={BRAND_GREEN} />
        </View>
      </ScreenLayout>
    );
  }

  if (loadError) {
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        headerTitle={t('account.title')}
        contentBg={bgColor}>
        <View className="flex-1 items-center justify-center px-8 py-20">
          <Ionicons
            name="alert-circle-outline"
            size={56}
            color={isDarkMode ? '#6B7280' : '#9CA3AF'}
          />
          <Text className={`${subtextColor} mt-4 text-center`}>{loadError}</Text>
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      headerTitle={t('account.title')}
      contentBg={bgColor}>
      <ScrollView
        className="flex-1"
        // On web the card sits inside the page gutter, so its edge lines up under the title.
        contentContainerStyle={{
          paddingBottom: 32,
          paddingHorizontal: isWebLayout ? gutter.value : 0,
        }}>
        <FormCard>
          {/* Profile Photo */}
          <View className="items-center py-8">
            <View className="relative">
              <Avatar
                uri={avatarUri}
                name={firstName || email}
                size={128}
                placeholderClassName={isDarkMode ? 'bg-[#243447]' : 'bg-brand-100'}
                textClassName={`text-5xl font-bold ${linkText}`}
              />
              <TouchableOpacity
                accessibilityLabel={t('account.changePhoto')}
                accessibilityRole="button"
                onPress={pickProfilePhoto}
                className="absolute bottom-0 right-0 h-10 w-10 items-center justify-center rounded-full border-4 border-white bg-brand-500"
                style={{
                  elevation: 3,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3.84,
                }}>
                <Ionicons name="camera" size={20} color={ON_BRAND_GREEN} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={pickProfilePhoto}
              className="mt-3">
              <Text className={`font-semibold ${linkText}`}>{t('account.changePhoto')}</Text>
            </TouchableOpacity>
          </View>

          <View className={isWebLayout ? '' : gutter.px}>
            <Text className={`text-lg font-bold ${textColor} mb-4`}>
              {t('account.personalInfo')}
            </Text>

            {/* First Name */}
            <View className="mb-4">
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('account.firstName')}
              </Text>
              <TextInput
                accessibilityLabel={t('account.firstName')}
                {...form.field('firstName')}
                value={firstName}
                onChangeText={setFirstName}
                className={`${inputBg} rounded-xl px-4 py-3 ${inputText} border ${borderColor}`}
                placeholderTextColor={placeholderColor}
              />
            </View>

            {/* Last Name */}
            <View className="mb-4">
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('account.lastName')}
              </Text>
              <TextInput
                accessibilityLabel={t('account.lastName')}
                {...form.field('lastName')}
                value={lastName}
                onChangeText={setLastName}
                className={`${inputBg} rounded-xl px-4 py-3 ${inputText} border ${borderColor}`}
                placeholderTextColor={placeholderColor}
              />
            </View>

            {/* Email — changed on its own screen, with a code sent to the new address. */}
            <View className="mb-4">
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('account.email')}
              </Text>
              <TextInput
                accessibilityLabel={t('account.email')}
                value={email}
                editable={false}
                autoCapitalize="none"
                className={`${inputBg} rounded-xl px-4 py-3 ${inputText} border ${borderColor}`}
                style={{ opacity: 0.6 }}
                placeholderTextColor={placeholderColor}
              />
              <TouchableOpacity
                testID="account-change-email"
                accessibilityRole="link"
                onPress={() => (navigation as any).navigate('ChangeEmail')}
                className="mt-1 self-start py-1">
                <Text className={`text-sm font-semibold ${linkText}`}>
                  {t('account.changeEmail')}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Phone Number — country flag/dial-code dropdown + national number */}
            <View className="mb-4">
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('account.phoneNumber')}
              </Text>
              <PhoneInput
                label={t('account.phoneNumber')}
                value={phone}
                onChangeText={setPhone}
                isDarkMode={isDarkMode}
                textColor={textColor}
                subtextColor={subtextColor}
                inputBg={inputBg}
                inputText={inputText}
                borderColor={borderColor}
                placeholderColor={placeholderColor}
                cardBg={cardBg}
              />
            </View>

            {/* Address — picked on a map */}
            <View className="mb-6">
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('account.address')}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setPickerVisible(true)}
                className={`${inputBg} rounded-xl border px-4 py-3 ${borderColor} flex-row items-center`}>
                <Ionicons name="location-outline" size={20} color={BRAND_GREEN} />
                <Text
                  className={`ml-3 flex-1 ${currentAddress ? inputText : subtextColor}`}
                  numberOfLines={2}>
                  {currentAddress
                    ? addressWithDetails(currentAddress, t)
                    : t('bookService.pickOnMap')}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={isDarkMode ? '#9CA3AF' : '#6B7280'}
                />
              </TouchableOpacity>
            </View>

            {/* Save — in the flow of the form, not a bar hovering over it. See the note in
              AddPetScreen for why an edit form does not earn a permanent strip of screen. */}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={handleSave}
              disabled={isSaving}
              className="mt-2 items-center rounded-2xl bg-brand-500 py-4"
              style={{ opacity: isSaving ? 0.7 : 1 }}>
              {isSaving ? (
                <ActivityIndicator color={ON_BRAND_GREEN} />
              ) : (
                <Text className="text-lg font-bold text-brand-900">{t('account.saveChanges')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </FormCard>
      </ScrollView>

      {/* Map picker for the address — opens on the saved address, else the current location */}
      {pickerVisible && (
        <MapAddressPicker
          visible
          title={t('account.yourAddress')}
          initialRegion={currentAddress?.location ?? DEFAULT_LOCATION}
          // A saved address opens where it is; only a profile without one starts from the GPS fix.
          locateOnOpen={!currentAddress?.location}
          initialAddress={currentAddress}
          isDarkMode={isDarkMode}
          onClose={() => setPickerVisible(false)}
          onSelect={(picked) => setAddress(picked)}
        />
      )}
    </ScreenLayout>
  );
}
