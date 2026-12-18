import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Pressable,
  type GestureResponderEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import ServicePhoto from '../../../components/shared/ServicePhoto';

import { BRAND_GREEN } from '../../../hooks/useThemeColors';
interface Pet {
  id: string;
  name: string;
  /** The kind of animal, as shown: the owner's words for an Other pet. */
  species: string;
  breed: string;
  sex: string;
  age: string;
  weight: string;
  height: string;
  image: string | null;
}

interface PetCardProps {
  pet: Pet;
  isDarkMode: boolean;
  cardBg: string;
  textColor: string;
  subtextColor: string;
  borderColor: string;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
  /**
   * The pet's health records, as a footer link (My Pets always passes it since FE-C5); without it
   * the card has no footer.
   */
  healthLink?: { href?: string; onPress: (event?: GestureResponderEvent) => void };
}

function PetCard({
  pet,
  isDarkMode,
  cardBg,
  textColor,
  subtextColor,
  borderColor,
  onEdit,
  onDelete,
  isDeleting = false,
  healthLink,
}: PetCardProps) {
  const { t } = useLocale();
  return (
    <View className={`${cardBg} mb-4 rounded-2xl border p-4 ${borderColor}`}>
      <View className="flex-row">
        {/* Placeholder layered BEHIND the photo, never swapped for it. The `pet.image ? …` form
            only covered a MISSING src; a src that exists and 404s (a cleaned-up upload, a stale
            URL, a brief offline moment) is still truthy, so the card drew a blank 80px square and
            pushed the pet's name off to the right of dead space. */}
        <ServicePhoto
          uri={pet.image}
          thumbWidth={240}
          radiusClass="rounded-xl"
          iconSize={32}
          fit="cover"
          className="mr-4 h-20 w-20"
        />
        <View className="flex-1">
          <Text className={`text-lg font-bold ${textColor}`}>{pet.name}</Text>
          <Text className={`text-sm ${subtextColor} mt-1`}>
            {[pet.species, pet.breed, pet.sex].filter(Boolean).join(' • ')}
          </Text>
          <View className="mt-2 flex-row flex-wrap">
            <Text className={`text-xs ${subtextColor} mr-4`}>
              {t('pets.age')}: {pet.age}
            </Text>
            <Text className={`text-xs ${subtextColor} mr-4`}>
              {t('pets.weight')}: {pet.weight}
            </Text>
            <Text className={`text-xs ${subtextColor}`}>
              {t('pets.height')}: {pet.height}
            </Text>
          </View>
        </View>
        <View className="justify-start">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('pets.editNamed', { name: pet.name })}
            onPress={onEdit}
            className="mb-3">
            <Ionicons name="pencil" size={20} color={BRAND_GREEN} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('pets.deleteNamed', { name: pet.name })}
            onPress={onDelete}
            disabled={isDeleting}>
            {isDeleting ? (
              <ActivityIndicator size="small" color="#EF4444" />
            ) : (
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            )}
          </TouchableOpacity>
        </View>
      </View>
      {healthLink ? (
        <Pressable
          {...({ href: healthLink.href } as object)}
          onPress={healthLink.onPress}
          accessibilityRole="link"
          accessibilityLabel={t('pets.healthNamed', { name: pet.name })}
          style={({ hovered }: any) => ({
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 40,
            marginTop: 12,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: isDarkMode ? '#2d3748' : '#E5E7EB',
            opacity: hovered ? 0.8 : 1,
            cursor: 'pointer',
          })}>
          <Ionicons name="medkit-outline" size={18} color={BRAND_GREEN} />
          <Text className={`ml-2 flex-1 text-sm font-semibold ${textColor}`}>
            {t('health.title')}
          </Text>
          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </Pressable>
      ) : null}
    </View>
  );
}

// A row of a paged list: drawn again only when its own props change, not whenever the list's
// screen does (review 2026-12-16, T21).
export default React.memo(PetCard);
