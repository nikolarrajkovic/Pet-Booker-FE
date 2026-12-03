import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ResponsiveGrid from '../../../components/shared/ResponsiveGrid';
import ListState, { MessageState } from '../../../components/shared/ListState';
import IllustratedEmptyState from '../../../components/shared/IllustratedEmptyState';
import SelectMenu from '../../../components/shared/SelectMenu';
import { anchorOf, type PopoverAnchor } from '../../../components/shared/AnchoredPopover';
import AddRecordButton from '../../../components/health/AddRecordButton';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useResponsive } from '../../../hooks/useResponsive';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { linkTo } from '../../../navigation/links';
import { useHealthOverview } from '../useHealthOverview';
import HealthPrivacyNote from '../components/HealthPrivacyNote';
import PetHealthCard from '../components/PetHealthCard';

/**
 * Health records home: one card per pet, with what is due next and the last record. A card opens
 * the pet's timeline; the button under it adds a record for that pet. Private to the owner
 * (backend `docs/community/health-records.md` §6.3).
 */
export default function HealthRecordsScreen() {
  const navigation = useNavigation<any>();
  const { goUp } = useAppNavigation();
  const { isProviderProfile } = useAuth();
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const overview = useHealthOverview();
  const pets = overview.data?.pets ?? [];
  const [petAnchor, setPetAnchor] = useState<PopoverAnchor | null>(null);

  const addFor = (petId: number) => navigation.navigate('AddPetHealthRecord', { petId });
  // One pet: straight to its form. Several: ask which.
  const addRecord = (event?: unknown) =>
    pets.length === 1
      ? addFor(pets[0].petId)
      : setPetAnchor(anchorOf(event) ?? ({} as PopoverAnchor));
  const canAdd = !isProviderProfile && pets.length > 0;

  return (
    <ScreenLayout
      headerVariant="standard"
      showBackButton
      // On the phone the area is reached from the Community tab; on the web it is a sidebar item.
      onBackPress={isWebLayout ? undefined : () => goUp('Community')}
      headerTitle={t('health.title')}
      headerSubtitle={t('health.homeSubtitle')}
      rightAction={canAdd ? <AddRecordButton variant="header" onPress={addRecord} /> : undefined}
      webHeaderRight={canAdd ? <AddRecordButton variant="page" onPress={addRecord} /> : undefined}>
      {isProviderProfile ? (
        <MessageState icon="lock-closed-outline" message={t('health.businessLogin')} />
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingTop: 16,
            paddingBottom: 32,
            paddingHorizontal: gutter.value,
          }}>
          <HealthPrivacyNote />
          <ListState isLoading={overview.isLoading} error={overview.error}>
            {pets.length === 0 ? (
              <IllustratedEmptyState
                image={require('../../../assets/empty-pets.png')}
                title={t('health.noPetsTitle')}
                body={t('health.noPetsBody')}
                actionLabel={t('health.noPetsAction')}
                onAction={() => navigation.navigate('AddPet', { goBackOnSave: true })}
              />
            ) : (
              <ResponsiveGrid columns={{ mobile: 1, tablet: 2, desktop: 3 }} gap={12} rowGap={0}>
                {pets.map((pet) => (
                  <View key={pet.petId}>
                    <PetHealthCard
                      pet={pet}
                      {...linkTo(navigation, 'PetHealth', { petId: pet.petId })}
                    />
                    {/* A sibling of the card, never inside it: the card is a link. */}
                    <AddRecordButton
                      variant="block"
                      label={t('health.addRecordFor', { name: pet.petName })}
                      {...linkTo(navigation, 'AddPetHealthRecord', { petId: pet.petId })}
                    />
                  </View>
                ))}
              </ResponsiveGrid>
            )}
          </ListState>
        </ScrollView>
      )}
      <SelectMenu
        visible={petAnchor !== null}
        onClose={() => setPetAnchor(null)}
        anchor={petAnchor}
        title={t('health.choosePet')}
        align="end"
        options={pets.map((pet) => ({
          key: String(pet.petId),
          label: pet.petName,
          onSelect: () => addFor(pet.petId),
        }))}
      />
    </ScreenLayout>
  );
}
