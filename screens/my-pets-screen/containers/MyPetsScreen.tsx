import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import { PetCard } from '../components';
import { getPets, deletePet, PetResponse, speciesLabel } from '../../../services/pets';
import { toPetFormValues } from '../../add-pet-screen/petForm';
import ActionPopup from '../../../components/shared/ActionPopup';
import IllustratedEmptyState from '../../../components/shared/IllustratedEmptyState';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { isCommunityLive } from '../../../navigation/communityFeatures';
import { linkTo } from '../../../navigation/links';
import { useResource } from '../../../hooks/useResource';
import { AdoptionListingView, getAdoptionListingsPage } from '../../../services/adoption-listings';

function resolveUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const base = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? '';
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}

export default function MyPetsScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const route = useRoute<any>();
  const {
    isDarkMode,
    cardBg,
    bgColor: contentBg,
    textColor,
    subtextColor,
    borderColor,
  } = useThemeColors();
  const { currentUser } = useAuth();
  const { t, tEnum } = useLocale();

  // Localized display shape for a pet (sex via tEnum, age via the yrs unit).
  const toPetCardShape = (p: PetResponse) => ({
    id: p.id,
    name: p.name,
    species: speciesLabel(tEnum, p.type, p.speciesDetail),
    breed: p.breed,
    sex: p.sex === 1 || p.sex === 2 ? tEnum('sex', p.sex) : t('pets.unspecified'),
    age: p.ageYears ? `${p.ageYears} ${t('pets.yearsShort')}` : t('pets.unknown'),
    weight: p.weightKg ? `${p.weightKg} kg` : '-',
    height: p.heightCm ? `${p.heightCm} cm` : '-',
    image: resolveUrl(p.photoUrl),
  });

  const [pets, setPets] = useState<PetResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeletePet, setPendingDeletePet] = useState<PetResponse | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // While adoption is live, deleting a pet with an open listing doesn't close the listing: the
  // confirm says so. Read when the confirm opens; a failure just leaves the sentence out.
  const adoptionLive = isCommunityLive('adoption');
  const openListings = useResource(
    ['adoption-listings', 'mine-open', currentUser?.id ?? 0],
    () =>
      getAdoptionListingsPage({ view: AdoptionListingView.Mine, isOpen: true, perPage: 5 })
        .then((page) => page.items)
        .catch(() => []),
    { enabled: adoptionLive && !!pendingDeletePet && !!currentUser }
  );
  const listedPet =
    !!pendingDeletePet &&
    (openListings.data ?? []).some((l) => l.petId === Number(pendingDeletePet.id));

  // Tracks the last refreshKey we fetched for — re-fetch only when it changes
  const prevRefreshKeyRef = useRef<number | undefined>(undefined);
  const hasFetchedOnceRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!currentUser) return;

      const refreshKey: number | undefined = (route.params as any)?.refreshKey;
      const needsFetch = !hasFetchedOnceRef.current || refreshKey !== prevRefreshKeyRef.current;

      if (!needsFetch) return;

      let cancelled = false;

      const load = async () => {
        setIsLoading(true);
        setError(null);
        try {
          const data = await getPets(currentUser.id);
          if (!cancelled) {
            setPets(data);
            hasFetchedOnceRef.current = true;
            prevRefreshKeyRef.current = refreshKey;
          }
        } catch (err: any) {
          if (!cancelled) setError(err?.message ?? t('pets.loadError'));
        } finally {
          if (!cancelled) setIsLoading(false);
        }
      };

      load();
      return () => {
        cancelled = true;
      };
    }, [currentUser, route.params, t])
  );

  const handleDelete = (pet: PetResponse) => {
    setPendingDeletePet(pet);
  };

  const confirmDelete = async () => {
    if (!pendingDeletePet) return;
    const pet = pendingDeletePet;
    setPendingDeletePet(null);
    setDeletingId(pet.id);
    try {
      await deletePet(pet.id);
      setPets((prev) => prev.filter((p) => p.id !== pet.id));
    } catch (err: any) {
      setDeleteError(err?.message ?? t('pets.deleteError'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      headerTitle={t('pets.title')}
      contentBg={contentBg}
      rightAction={
        <TouchableOpacity
          accessibilityLabel={t('pets.addPet')}
          accessibilityRole="button"
          onPress={() => (navigation as any).navigate('AddPet')}
          className="h-10 w-10 items-center justify-center rounded-full bg-white">
          <Ionicons name="add" size={24} color={BRAND_GREEN} />
        </TouchableOpacity>
      }>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: 24,
          paddingBottom: 20,
          paddingHorizontal: gutter.value,
        }}>
        {isLoading ? (
          <ActivityIndicator size="large" color={BRAND_GREEN} style={{ marginTop: 40 }} />
        ) : error ? (
          <Text className={`mt-10 text-center ${subtextColor}`}>{error}</Text>
        ) : pets.length === 0 ? (
          <IllustratedEmptyState
            image={require('../../../assets/empty-pets.png')}
            title={t('pets.emptyTitle')}
            body={t('pets.emptyBody')}
            actionLabel={t('pets.addFirst')}
            onAction={() => (navigation as any).navigate('AddPet')}
          />
        ) : (
          pets.map((pet) => (
            <PetCard
              key={pet.id}
              pet={toPetCardShape(pet)}
              isDarkMode={isDarkMode}
              cardBg={cardBg}
              textColor={textColor}
              subtextColor={subtextColor}
              borderColor={borderColor}
              // Its own address (/pets/{id}/edit); the values ride along so the form opens at once.
              onEdit={() =>
                (navigation as any).navigate('EditPet', {
                  petId: pet.id,
                  pet: toPetFormValues(pet),
                })
              }
              onDelete={() => handleDelete(pet)}
              isDeleting={deletingId === pet.id}
              healthLink={
                isCommunityLive('health')
                  ? linkTo(navigation, 'PetHealth', { petId: Number(pet.id) })
                  : undefined
              }
            />
          ))
        )}
      </ScrollView>

      <ActionPopup
        visible={!!pendingDeletePet}
        mode="error"
        // While health records are live, deleting a pet also deletes its records: say so. A dark
        // build never mentions a feature nobody can see.
        text={[
          t('pets.deleteConfirm', { name: pendingDeletePet?.name ?? t('pets.thisPet') }),
          isCommunityLive('health') ? t('pets.deleteHealthNote') : null,
          listedPet
            ? t('adoption.petHasOpenListing', {
                name: pendingDeletePet?.name ?? t('pets.thisPet'),
              })
            : null,
        ]
          .filter(Boolean)
          .join(' ')}
        buttonText={t('common.delete')}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDeletePet(null)}
      />

      <ActionPopup
        visible={!!deleteError}
        mode="error"
        text={deleteError ?? ''}
        buttonText={t('common.ok')}
        onConfirm={() => setDeleteError(null)}
        onCancel={() => setDeleteError(null)}
      />
    </ScreenLayout>
  );
}
