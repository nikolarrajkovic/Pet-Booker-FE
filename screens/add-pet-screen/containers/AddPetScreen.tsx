import React, { useState, useEffect, useRef } from 'react';
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useFormChain } from '../../../hooks/useFormChain';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import FormIssues from '../../../components/shared/FormIssues';
import { PetPhotoUploader, SexSelector } from '../components';
import DatePicker from '../../../components/shared/DatePicker';
import SpeciesPicker from '../../../components/shared/SpeciesPicker';
import {
  createPet,
  getPet,
  updatePet,
  PetSpecies,
  SPECIES_DETAIL_MAX_LENGTH,
} from '../../../services/pets';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import { petFormSeedFromListing, toPetFormValues, type PetFormValues } from '../petForm';
import { useResource } from '../../../hooks/useResource';
import { getAdoptionListing } from '../../../services/adoption-listings';
import { getErrorMessage } from '../../../services/http';
import { useAuth } from '../../../context/AuthContext';
import { showAlert } from '../../../services/alert';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResponsive } from '../../../hooks/useResponsive';
import { formatBirthDate } from '../../../i18n/dates';
import { decimalInput } from '../../../services/decimal-input';

type AddPetRouteParams = {
  // Set by flows that push AddPet mid-task (e.g. BookService with no pets):
  // after a successful save, pop back to the caller instead of going to MyPets.
  goBackOnSave?: boolean;
  /** EditPet: the pet being edited. Its address (`/pets/{id}/edit`) carries only this. */
  petId?: number | string;
  /** EditPet opened from My Pets: the pet's values in memory, so the form opens at once. */
  pet?: PetFormValues;
  /** "Add {name} to My Pets" after an adoption: a new pet filled in from that listing. */
  fromAdoptionListingId?: number;
};

/**
 * Add Pet (`/pets/new`) and Edit Pet (`/pets/{id}/edit`): one form. Opened from My Pets, Edit Pet
 * starts from the values handed over in memory; opened from its address (a reload, a bookmark,
 * the browser's back and forward) it has only the id, so it loads the pet first. Edit Pet used to
 * share Add Pet's route with the whole pet as a param, which the web wrote into the address as
 * `/pets/new?pet=[object Object]` and a reload handed back as that string: an empty form.
 */
export default function AddPetScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<{ params: AddPetRouteParams }, 'params'>>();
  const { bgColor } = useThemeColors();
  const { t } = useLocale();
  const handedOver = route.params?.pet;
  const petId = route.params?.petId;
  const needsLoad = !handedOver && petId != null;
  const { currentUser } = useAuth();
  const fromListingId = Number(route.params?.fromAdoptionListingId);
  const fromListing = !needsLoad && !handedOver && Number.isFinite(fromListingId);
  // Its own cache key, read once: a refresh of the listing elsewhere must not reseed the form.
  const listingSeed = useResource(
    ['adoption-listings', fromListingId, currentUser?.id ?? 0, 'pet'],
    () => getAdoptionListing(fromListingId),
    { enabled: fromListing, revalidate: false }
  );
  const [loaded, setLoaded] = useState<PetFormValues | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!needsLoad) return;
    let cancelled = false;
    setLoadError(null);
    getPet(petId)
      .then((pet) => {
        if (!cancelled) setLoaded(toPetFormValues(pet));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(getErrorMessage(error, t('pets.loadError')));
      });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, petId, t]);

  if (needsLoad && !loaded) {
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        headerTitle={t('addPet.titleEdit')}
        contentBg={bgColor}>
        {loadError ? (
          <MessageState
            icon="alert-circle-outline"
            tone="error"
            message={loadError}
            action={{
              label: t('profile.pets'),
              onPress: () => (navigation as any).navigate('MyPets'),
            }}
          />
        ) : (
          <LoadingState />
        )}
      </ScreenLayout>
    );
  }

  if (fromListing && listingSeed.isLoading) {
    return (
      <ScreenLayout
        narrow
        headerVariant="standard"
        showBackButton
        headerTitle={t('addPet.titleAdd')}
        contentBg={bgColor}>
        <LoadingState />
      </ScreenLayout>
    );
  }

  const existingPet = handedOver ?? loaded ?? undefined;
  // A failed listing load starts an empty form: the adopter can still add the pet by hand.
  const seed =
    !existingPet && fromListing && listingSeed.data
      ? petFormSeedFromListing(listingSeed.data)
      : undefined;
  return (
    <PetForm
      // A fresh form per pet: its fields take their starting values once, when they mount.
      key={existingPet?.id ?? (seed ? `listing-${fromListingId}` : 'new')}
      existingPet={existingPet}
      seed={seed}
      goBackOnSave={route.params?.goBackOnSave}
    />
  );
}

function PetForm({
  existingPet,
  seed,
  goBackOnSave,
}: {
  existingPet?: PetFormValues;
  /** A new pet's starting values (from an adoption listing); ignored when editing. */
  seed?: PetFormValues;
  goBackOnSave?: boolean;
}) {
  const gutter = usePageGutter();
  const { isWebLayout } = useResponsive();
  const navigation = useNavigation();
  const {
    isDarkMode,
    bgColor: contentBg,
    textColor,
    inputBg,
    inputText,
    borderColor,
    hex,
  } = useThemeColors();
  const { showError } = useToast();
  const { currentUser } = useAuth();
  const { t } = useLocale();

  const [isMetric, setIsMetric] = useState(true);
  const [weightUnit, setWeightUnit] = useState('kg');
  const [heightUnit, setHeightUnit] = useState('cm');

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (__DEV__) console.log('Location permission denied, defaulting to metric');
          return;
        }

        const location = await Location.getCurrentPositionAsync({});
        const geocode = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });

        if (geocode[0]?.isoCountryCode) {
          const countryCode = geocode[0].isoCountryCode;
          const imperialCountries = ['US', 'LR', 'MM'];
          const useMetric = !imperialCountries.includes(countryCode);

          setIsMetric(useMetric);
          setWeightUnit(useMetric ? 'kg' : 'lbs');
          setHeightUnit(useMetric ? 'cm' : 'in');

          if (__DEV__) console.log('Country:', countryCode, 'isMetric:', useMetric);
        }
      } catch (error) {
        if (__DEV__) console.log('Error getting location:', error);
      }
    })();
  }, []);

  const placeholderColor = isDarkMode ? '#6B7280' : undefined;

  const [petPhotos, setPetPhotos] = useState<{ uri: string; fileName?: string }[]>(() => {
    if (existingPet?.photos?.length) {
      const base = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';
      return existingPet.photos.map((p) => ({
        uri:
          p.src.startsWith('http://') || p.src.startsWith('https://')
            ? p.src
            : `${base}${p.src.startsWith('/') ? '' : '/'}${p.src}`,
        fileName: p.name,
      }));
    }
    return existingPet?.image ? [{ uri: existingPet.image }] : [];
  });
  const [mainPhotoIndex, setMainPhotoIndex] = useState(() => {
    const i = existingPet?.photos?.findIndex((p) => p.isSelected) ?? -1;
    return i >= 0 ? i : 0;
  });
  // What the fields start from: the pet being edited, else a seed (an adopted animal), else empty.
  const start = existingPet ?? seed;
  const [petName, setPetName] = useState(start?.name || '');
  const [petType, setPetType] = useState<number | null>(start?.petTypeNum ?? null);
  // What an Other animal is ("Dwarf rabbit"); kept while another species is picked, so switching
  // away and back does not lose it, and sent only for Other.
  const [speciesDetail, setSpeciesDetail] = useState(start?.speciesDetail || '');
  const isOther = petType === PetSpecies.Other;
  const [breed, setBreed] = useState(start?.breed || '');
  const [sex, setSex] = useState<number | null>(start?.sexNum ?? null);
  const [birthDate, setBirthDate] = useState<Date | null>(
    start?.dateOfBirth ? new Date(start.dateOfBirth) : null
  );
  const [showBirthDatePicker, setShowBirthDatePicker] = useState(false);
  const [weight, setWeight] = useState(existingPet?.weight || '');
  const [height, setHeight] = useState(existingPet?.height || '');
  const [dietaryNotes, setDietaryNotes] = useState(existingPet?.dietaryNotes || '');
  const [favoriteFood, setFavoriteFood] = useState(existingPet?.favoriteFood || '');
  const [additionalNotes, setAdditionalNotes] = useState(existingPet?.additionalNotes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  // Lets a failed save scroll back to the first error, which is the photo picker at the top.
  const scrollRef = useRef<ScrollView>(null);

  // Required fields mirror the server's Pet validators exactly: Name, Type, Breed and at least
  // one photo. Sex, birth date, weight and height are OPTIONAL there and are optional here now —
  // the form used to demand all four, so an owner who did not know their rescue's exact birth
  // date or its height in centimetres could not add a pet at all. A pet is a prerequisite for
  // booking, so that blocked the whole funnel over data the platform never needed.
  // An Other animal also needs to say what it is (the API refuses Other without it).
  const speciesDetailError = !isOther
    ? undefined
    : !speciesDetail.trim()
      ? t('species.errDetail')
      : speciesDetail.trim().length > SPECIES_DETAIL_MAX_LENGTH
        ? t('species.errDetailLong')
        : undefined;
  const errors = hasAttemptedSave
    ? {
        photos: petPhotos.length === 0 ? t('addPet.errPhotos') : undefined,
        petName: !petName.trim() ? t('addPet.errName') : undefined,
        petType: petType === null ? t('addPet.errType') : undefined,
        speciesDetail: speciesDetailError,
        breed: !breed.trim() ? t('addPet.errBreed') : undefined,
      }
    : ({} as Record<string, string | undefined>);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== 'granted') {
      showAlert(t('account.permissionNeededTitle'), t('addPet.permissionPhotoMsg'));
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
      setPetPhotos([...petPhotos, { uri, fileName: asset.fileName ?? undefined }]);
    }
  };

  const removePhoto = (index: number) => {
    setPetPhotos(petPhotos.filter((_, i) => i !== index));
    setMainPhotoIndex((cur) => (index === cur ? 0 : index < cur ? cur - 1 : cur));
  };

  const handleSave = async () => {
    setHasAttemptedSave(true);
    const missing = [
      petPhotos.length === 0 ? t('addPet.errPhotos') : null,
      !petName.trim() ? t('addPet.errName') : null,
      petType === null ? t('addPet.errType') : null,
      speciesDetailError ?? null,
      !breed.trim() ? t('addPet.errBreed') : null,
    ].filter((m): m is string => !!m);
    if (missing.length > 0) {
      // Each message shows once, under its own field. Above Save one line names the fields
      // ("To continue: Photos, Pet Name"), so a press with the field scrolled away still says
      // what is missing. A toast repeated every message as well, so each one read three times
      // (app review 2026-11-13).
      // Native only: on web `ScreenLayout` owns a single page-level scroller and
      // styles/document-scroll.web.ts flattens this ScrollView into it, so its own scrollTo is a
      // no-op there (the same reason useNearBottomLoader needs a .web variant that walks up to
      // the real scroll parent). Harmless when it does nothing — the toast already carried the
      // message.
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setIsSubmitting(true);
    try {
      const input = {
        ownerUserId: currentUser?.id ?? 0,
        petName,
        petType: petType!,
        speciesDetail,
        breed,
        sex: sex!,
        birthDate,
        weight,
        weightUnit,
        height,
        heightUnit,
        dietaryNotes,
        favoriteFood,
        additionalNotes,
        petPhotos: petPhotos.map((p, i) => ({ ...p, isSelected: i === mainPhotoIndex })),
      };
      if (existingPet?.id) {
        await updatePet({
          ...input,
          petId: existingPet.id,
          originalPhotos: existingPet.photos,
        });
      } else {
        await createPet(input);
      }
      if (goBackOnSave && navigation.canGoBack()) {
        navigation.goBack();
      } else {
        // popTo, not navigate: in React Navigation v7 `navigate` no longer
        // pops back to an existing screen, so it would PUSH a second MyPets
        // on top of this AddPet — leaving "Add pet" under the back button.
        // popTo pops back to the MyPets we came from (and falls back to
        // replacing this screen if there isn't one in the stack).
        (navigation as any).popTo('MyPets', { refreshKey: Date.now() });
      }
    } catch (error) {
      showError(getErrorMessage(error, t('addPet.saveFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Enter walks the text fields and saves from the last one. Pet type, sex, birth date and the
  // photo picker are not text fields, so they sit outside the chain — Enter skips over them, and
  // the validation in `handleSave` is what catches any the user left unset.
  // The species detail joins the chain only while it is on screen (Other picked): a chained field
  // that isn't mounted would swallow Enter from Breed.
  const form = useFormChain(
    isOther
      ? ['petName', 'breed', 'speciesDetail', 'weight', 'height', 'dietaryNotes', 'favoriteFood']
      : ['petName', 'breed', 'weight', 'height', 'dietaryNotes', 'favoriteFood'],
    handleSave
  );

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      headerTitle={existingPet ? t('addPet.titleEdit') : t('addPet.titleAdd')}
      contentBg={contentBg}>
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 24,
          paddingBottom: 32,
          paddingHorizontal: gutter.value,
        }}>
        <FormCard>
          {seed ? (
            <View
              className="mb-4 flex-row rounded-xl p-3"
              style={{ backgroundColor: hex.inputBg }}
              testID="add-pet-from-listing-note">
              <Ionicons name="heart-outline" size={18} color={hex.subtext} />
              <Text className={`ml-2 flex-1 text-sm ${textColor}`}>
                {t('adoption.addToMyPetsNote')}
              </Text>
            </View>
          ) : null}
          <PetPhotoUploader
            photos={petPhotos.map((p) => p.uri)}
            isDarkMode={isDarkMode}
            textColor={textColor}
            onPickImage={pickImage}
            onRemovePhoto={removePhoto}
            selectedIndex={mainPhotoIndex}
            onSetMain={setMainPhotoIndex}
            error={errors.photos}
          />

          {/* Pet Name */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.petName')} <Text className="text-red-500">*</Text>
            </Text>
            <TextInput
              accessibilityLabel={t('addPet.petName')}
              {...form.field('petName')}
              placeholder={t('addPet.petNamePlaceholder')}
              placeholderTextColor={placeholderColor}
              value={petName}
              onChangeText={setPetName}
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${errors.petName ? 'border-red-500' : borderColor}`}
            />
            {errors.petName ? (
              <Text className="mt-1 text-xs text-red-500">{errors.petName}</Text>
            ) : null}
          </View>
          {/* Breed */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.breed')} <Text className="text-red-500">*</Text>
            </Text>
            <TextInput
              accessibilityLabel={t('addPet.breed')}
              {...form.field('breed')}
              placeholder={t('addPet.breedPlaceholder')}
              placeholderTextColor={placeholderColor}
              value={breed}
              onChangeText={setBreed}
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${errors.breed ? 'border-red-500' : borderColor}`}
            />
            {errors.breed ? (
              <Text className="mt-1 text-xs text-red-500">{errors.breed}</Text>
            ) : null}
          </View>

          <SpeciesPicker
            value={petType}
            onChange={setPetType}
            detail={speciesDetail}
            onChangeDetail={setSpeciesDetail}
            error={errors.petType}
            detailError={errors.speciesDetail}
            detailInputProps={form.field('speciesDetail')}
          />

          <SexSelector
            selectedSex={sex}
            onSelectSex={setSex}
            isDarkMode={isDarkMode}
            textColor={textColor}
            inputBg={inputBg}
            error={errors.sex}
          />
          {/* Birth Date */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.birthDate')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setShowBirthDatePicker((v) => !v)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: 12,
                paddingHorizontal: 16,
                paddingVertical: 13,
                borderWidth: 1,
                borderColor: errors.birthDate ? '#EF4444' : hex.border,
              }}
              className={`${inputBg}`}>
              <Ionicons
                name="calendar-outline"
                size={20}
                color={isDarkMode ? '#9CA3AF' : '#6B7280'}
              />
              <Text
                style={{
                  marginLeft: 10,
                  fontSize: 15,
                  color: birthDate
                    ? isDarkMode
                      ? '#ffffff'
                      : '#111827'
                    : isDarkMode
                      ? '#6B7280'
                      : '#9CA3AF',
                  flex: 1,
                }}>
                {birthDate ? formatBirthDate(birthDate) : t('addPet.selectBirthDate')}
              </Text>
              <Ionicons
                name={showBirthDatePicker ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={isDarkMode ? '#9CA3AF' : '#6B7280'}
              />
            </TouchableOpacity>
            {showBirthDatePicker && (
              <DatePicker
                value={birthDate ?? new Date()}
                maxDate={new Date()}
                isDarkMode={isDarkMode}
                onChange={(date) => {
                  setBirthDate(date);
                  setShowBirthDatePicker(false);
                }}
                onClose={() => setShowBirthDatePicker(false)}
              />
            )}
            {errors.birthDate ? (
              <Text className="mt-1 text-xs text-red-500">{errors.birthDate}</Text>
            ) : null}
          </View>

          {/* Weight, Height: side by side on the phone, one per row in the web form like every
              other field there (feedback 2026-10-20). */}
          <View className={isWebLayout ? '' : 'mb-4 flex-row gap-3'}>
            <View className={isWebLayout ? 'mb-4' : 'flex-1'}>
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('addPet.weight', { unit: weightUnit })}
              </Text>
              <TextInput
                accessibilityLabel={t('addPet.weight', { unit: weightUnit })}
                {...form.field('weight')}
                placeholder={t('addPet.egPlaceholder', { value: isMetric ? '20' : '50' })}
                placeholderTextColor={placeholderColor}
                value={weight}
                // A number and nothing else, on every keyboard (see services/decimal-input.ts).
                onChangeText={(text) => setWeight(decimalInput(text))}
                keyboardType="decimal-pad"
                inputMode="decimal"
                className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${errors.weight ? 'border-red-500' : borderColor}`}
              />
              {errors.weight ? (
                <Text className="mt-1 text-xs text-red-500">{errors.weight}</Text>
              ) : null}
            </View>
            <View className={isWebLayout ? 'mb-4' : 'flex-1'}>
              <Text className={`text-sm font-semibold ${textColor} mb-2`}>
                {t('addPet.height', { unit: heightUnit })}
              </Text>
              <TextInput
                accessibilityLabel={t('addPet.height', { unit: heightUnit })}
                {...form.field('height')}
                placeholder={t('addPet.egPlaceholder', { value: isMetric ? '50' : '20' })}
                placeholderTextColor={placeholderColor}
                value={height}
                onChangeText={(text) => setHeight(decimalInput(text))}
                keyboardType="decimal-pad"
                inputMode="decimal"
                className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${errors.height ? 'border-red-500' : borderColor}`}
              />
              {errors.height ? (
                <Text className="mt-1 text-xs text-red-500">{errors.height}</Text>
              ) : null}
            </View>
          </View>

          {/* Dietary Notes */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.dietaryNotes')}
            </Text>
            <TextInput
              accessibilityLabel={t('addPet.dietaryNotes')}
              {...form.field('dietaryNotes')}
              placeholder={t('addPet.dietaryPlaceholder')}
              placeholderTextColor={placeholderColor}
              value={dietaryNotes}
              onChangeText={setDietaryNotes}
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${borderColor}`}
            />
          </View>
          {/* Favorite Food */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.favoriteFood')}
            </Text>
            <TextInput
              accessibilityLabel={t('addPet.favoriteFood')}
              {...form.field('favoriteFood')}
              placeholder={t('addPet.favoritePlaceholder')}
              placeholderTextColor={placeholderColor}
              value={favoriteFood}
              onChangeText={setFavoriteFood}
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${borderColor}`}
            />
          </View>

          {/* Additional Notes */}
          <View className="mb-4">
            <Text className={`text-sm font-semibold ${textColor} mb-2`}>
              {t('addPet.additionalNotes')}
            </Text>
            <TextInput
              accessibilityLabel={t('addPet.additionalNotes')}
              placeholder={t('addPet.additionalPlaceholder')}
              placeholderTextColor={placeholderColor}
              value={additionalNotes}
              onChangeText={setAdditionalNotes}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${borderColor}`}
            />
          </View>

          {/* Save — the last thing in the form, not a bar hovering over it. A long create/edit
            form does not need its CTA reachable at every scroll offset, and pinning one costs
            ~84px of every screenful and lands on top of whatever field has focus. */}
          <FormIssues
            compact
            issues={(
              [
                ['photos', t('addPet.petPhoto')],
                ['petName', t('addPet.petName')],
                ['petType', t('addPet.type')],
                ['speciesDetail', t('species.detailLabel')],
                ['breed', t('addPet.breed')],
              ] as const
            )
              .filter(([key]) => !!errors[key])
              .map(([key, label]) => ({ label, message: errors[key] as string }))}
            className="mb-3 mt-2"
          />
          <TouchableOpacity
            accessibilityRole="button"
            disabled={isSubmitting}
            style={{ opacity: isSubmitting ? 0.7 : 1 }}
            onPress={handleSave}
            className="mt-2 items-center rounded-2xl bg-brand-500 py-4">
            {isSubmitting ? (
              <ActivityIndicator color={ON_BRAND_GREEN} />
            ) : (
              <Text className="text-lg font-bold text-brand-900">{t('addPet.savePet')}</Text>
            )}
          </TouchableOpacity>
        </FormCard>
      </ScrollView>
    </ScreenLayout>
  );
}
