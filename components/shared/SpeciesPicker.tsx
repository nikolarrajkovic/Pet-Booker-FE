import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PetSpecies, SPECIES_DETAIL_MAX_LENGTH, isOfferedSpecies } from '../../services/pets';
import { useLocale } from '../../context/LocaleContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useThemeColors } from '../../hooks/useThemeColors';

// Values are PetSpeciesType FLAGS (1, 2, 4, …, 64), not sequential ints. Other is any animal the
// named ones don't cover; picking it asks what the animal is.
const SPECIES = [
  { value: PetSpecies.Dog, emoji: '🐕', label: 'Dog' },
  { value: PetSpecies.Cat, emoji: '🐈', label: 'Cat' },
  { value: PetSpecies.Parrot, emoji: '🦜', label: 'Parrot' },
  { value: PetSpecies.Turtle, emoji: '🐢', label: 'Turtle' },
  { value: PetSpecies.Fish, emoji: '🐠', label: 'Fish' },
  { value: PetSpecies.Snake, emoji: '🐍', label: 'Snake' },
  { value: PetSpecies.Other, emoji: '🐾', label: 'Other' },
].filter((species) => isOfferedSpecies(species.value));

type SpeciesPickerProps = {
  /** One PetSpecies flag, or null while nothing is picked. */
  value: number | null;
  onChange: (species: number) => void;
  /** What an Other animal is ("Dwarf rabbit"); shown only while Other is picked. */
  detail: string;
  onChangeDetail: (detail: string) => void;
  /** Default `addPet.type`. */
  label?: string;
  /** Default true: the label carries the red asterisk. */
  required?: boolean;
  /** Species missing. */
  error?: string;
  /** Detail missing or too long. */
  detailError?: string;
  /** Spread onto the detail field, e.g. `form.field('speciesDetail')` from useFormChain. */
  detailInputProps?: object;
  /** A line under the chips (adoption passes its protected-species notice). */
  notice?: string;
};

/**
 * Which kind of animal a pet is: one chip per species the app offers, and, for Other, a field
 * saying what it is. Shared by Add/Edit Pet and the adoption listing form.
 *
 * A phone gets thumb-sized chips three to a row; the web gets inline chips sized to their label,
 * since at phone size seven of them fill a third of the form.
 */
export default function SpeciesPicker({
  value,
  onChange,
  detail,
  onChangeDetail,
  label,
  required = true,
  error,
  detailError,
  detailInputProps,
  notice,
}: SpeciesPickerProps) {
  const { t, tEnum } = useLocale();
  const { isWebLayout } = useResponsive();
  const { isDarkMode, inputBg, inputText, textColor, subtextColor, borderColor, placeholderColor } =
    useThemeColors();

  return (
    <View className="mb-6">
      <Text className={`text-sm font-semibold ${textColor} mb-3`}>
        {label ?? t('addPet.type')}
        {required ? <Text className="text-red-500"> *</Text> : null}
      </Text>
      <View className="flex-row flex-wrap" style={{ gap: 12 }}>
        {SPECIES.map((species) => {
          const selected = value === species.value;
          return (
            <TouchableOpacity
              key={species.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              // react-native-web announces aria-pressed, not accessibilityState.
              aria-pressed={selected}
              onPress={() => onChange(species.value)}
              className={`justify-center rounded-xl border-2 ${
                isWebLayout ? 'flex-row items-center px-3 py-2' : 'items-center px-4 py-3'
              } ${
                selected
                  ? 'border-brand-500 bg-brand-500'
                  : error
                    ? `${isDarkMode ? inputBg : 'bg-white'} border-red-500`
                    : `${isDarkMode ? inputBg : 'bg-white'} ${isDarkMode ? 'border-gray-600' : 'border-gray-200'}`
              }`}
              // Three to a row that fill it, at least 44px tall.
              style={
                isWebLayout
                  ? undefined
                  : { flexGrow: 1, flexBasis: '28%', maxWidth: '33.33%', minHeight: 44 }
              }>
              <Text
                style={
                  isWebLayout ? { fontSize: 18, marginRight: 8 } : { fontSize: 32, marginBottom: 4 }
                }>
                {species.emoji}
              </Text>
              <Text
                className={`text-xs font-medium ${selected ? 'text-brand-900' : isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                {tEnum('petSpeciesType', species.value, species.label)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text className="mt-1 text-xs text-red-500">{error}</Text> : null}
      {notice ? (
        <View className="mt-2 flex-row items-start">
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={isDarkMode ? '#9CA3AF' : '#6B7280'}
            style={{ marginRight: 6, marginTop: 1 }}
          />
          <Text className={`flex-1 text-xs ${subtextColor}`}>{notice}</Text>
        </View>
      ) : null}

      {value === PetSpecies.Other ? (
        <View className="mt-4">
          <Text className={`text-sm font-semibold ${textColor} mb-2`}>
            {t('species.detailLabel')}
            {required ? <Text className="text-red-500"> *</Text> : null}
          </Text>
          <TextInput
            {...detailInputProps}
            accessibilityLabel={t('species.detailLabel')}
            placeholder={t('species.detailPlaceholder')}
            placeholderTextColor={placeholderColor}
            value={detail}
            onChangeText={onChangeDetail}
            maxLength={SPECIES_DETAIL_MAX_LENGTH}
            className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${
              detailError ? 'border-red-500' : borderColor
            }`}
          />
          {detailError ? <Text className="mt-1 text-xs text-red-500">{detailError}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
