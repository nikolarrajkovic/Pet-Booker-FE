import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Button from '../../../components/shared/Button';
import AdoptionAgreementCard from '../../../components/shared/AdoptionAgreementCard';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { showAlert } from '../../../services/alert';
import { getErrorMessage } from '../../../services/http';
import { deletePet, type PetResponse } from '../../../services/pets';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';
import { isFosterRequest } from '../fosterStay';
import { animalName } from '../requestActions';

type Props = {
  request: AdoptionRequestDto;
  /** The lister's view: the listing's `petId`, when it was listed from one of their pets. */
  listingPetId?: number | null;
  /** The lister's pets, to tell whether that pet is still among them. */
  pets?: PetResponse[];
  onPetRemoved?: () => void;
};

/**
 * A completed adoption, as each side sees it (backend `docs/community/adoption-frontend.md`
 * §6.3.6): the headline, the agreement's completed card for the giver or the adopter, and then the
 * next step: the adopter adds the animal to My Pets (a fresh pet, filled in from the listing); the
 * giver may remove it from theirs, while it is still there.
 */
export default function CompletedActions({ request, listingPetId, pets, onPetRemoved }: Props) {
  const navigation = useNavigation<any>();
  const { t } = useLocale();
  const { showError, showSuccess } = useToast();
  const { textColor, subtextColor, cardBg, borderColor } = useThemeColors();
  const [removing, setRemoving] = useState(false);
  const name = animalName(request.adoptionListing, t('adoption.thisAnimal'));
  const isLister = request.isForMyListing;
  const pet =
    isLister && listingPetId != null
      ? pets?.find((p) => Number(p.id) === Number(listingPetId))
      : undefined;

  const removePet = () =>
    pet &&
    showAlert(t('adoption.removeFromMyPets'), t('pets.deleteConfirm', { name: pet.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          setRemoving(true);
          try {
            await deletePet(pet.id);
            showSuccess(t('adoption.petRemoved', { name: pet.name }));
            onPetRemoved?.();
          } catch (error) {
            showError(getErrorMessage(error, t('pets.deleteError')));
          } finally {
            setRemoving(false);
          }
        },
      },
    ]);

  return (
    <View testID="adoption-completed" className={`rounded-2xl border p-4 ${cardBg} ${borderColor}`}>
      <Text accessibilityRole="header" className={`text-lg font-bold ${textColor}`}>
        {isLister
          ? t('adoption.completedLister', {
              name,
              adopter: request.requester?.displayName ?? t('community.deletedMember'),
            })
          : t('adoption.completedAdopter', { name })}
      </Text>
      {/* A carer who kept a foster animal never agreed to the adoption agreement's template. */}
      {isFosterRequest(request) ? null : (
        <AdoptionAgreementCard
          variant="completed"
          role={isLister ? 'giver' : 'adopter'}
          style={{ marginTop: 12 }}
        />
      )}
      {request.isMine ? (
        <View className="mt-3">
          <Button
            text={t('adoption.addToMyPets', { name })}
            onPress={() =>
              navigation.navigate('AddPet', {
                fromAdoptionListingId: request.adoptionListingId,
                goBackOnSave: true,
              })
            }
          />
        </View>
      ) : null}
      {pet ? (
        <View className="mt-3">
          <Text className={`mb-2 text-sm ${subtextColor}`}>
            {t('adoption.stillInMyPets', { name: pet.name })}
          </Text>
          <Button
            text={t('adoption.removeFromMyPets')}
            variant="outline"
            disabled={removing}
            onPress={removePet}
          />
        </View>
      ) : null}
    </View>
  );
}
