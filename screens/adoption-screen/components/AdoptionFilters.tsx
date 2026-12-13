import React from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { ChoiceChips, MultiChoiceChips } from '../../../components/shared/ChoiceChips';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { speciesLabel } from '../../../services/pets';
import { AdoptionAgeBand, AdoptionSize } from '../../../services/adoption-listings';
import {
  ADOPTION_FILTER_SPECIES,
  FOSTER_WEEK_FILTERS,
  showsAgeFilter,
  withSpecies,
  type AdoptionFilterValues,
  type AdoptionListTab,
} from '../adoptionFilters';

type Props = {
  value: AdoptionFilterValues;
  onChange: (next: AdoptionFilterValues) => void;
  /** The Foster tab adds "How long can you help?" (fostering.md §5.2). */
  tab?: AdoptionListTab;
};

/**
 * The adoption filter controls, used by the web rail (applied on change) and the phone sheet (a
 * draft, applied by its button). Everything is a server filter (`toListingQuery`).
 */
export default function AdoptionFilters({ value, onChange, tab = 'adopt' }: Props) {
  const { t, tEnum, tPlural } = useLocale();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const set = (patch: Partial<AdoptionFilterValues>) => onChange({ ...value, ...patch });

  return (
    <View>
      {tab === 'foster' ? (
        <ChoiceChips
          label={t('adoption.filterFosterWeeks')}
          options={[
            { value: -1, label: t('adoption.filterAnyLength') },
            ...FOSTER_WEEK_FILTERS.map((weeks) => ({
              value: weeks,
              label: tPlural(
                weeks,
                {
                  one: 'adoption.filterUpToWeeksOne',
                  few: 'adoption.filterUpToWeeksFew',
                  many: 'adoption.filterUpToWeeks',
                },
                { n: weeks }
              ),
            })),
          ]}
          value={value.maxFosterWeeks ?? -1}
          onChange={(weeks) => set({ maxFosterWeeks: weeks == null || weeks < 0 ? null : weeks })}
        />
      ) : null}
      <MultiChoiceChips
        label={t('adoption.filterSpecies')}
        options={ADOPTION_FILTER_SPECIES.map((s) => ({
          value: s,
          label: speciesLabel(tEnum, s) || String(s),
        }))}
        value={value.species}
        onChange={(species) => onChange(withSpecies(value, species))}
      />
      <ChoiceChips
        label={t('adoption.filterSex')}
        options={[
          { value: 0, label: t('adoption.filterAnySex') },
          { value: 1, label: tEnum('sex', 1, 'Male') },
          { value: 2, label: tEnum('sex', 2, 'Female') },
        ]}
        value={value.sex ?? 0}
        onChange={(sex) => set({ sex: sex ? sex : null })}
      />
      {showsAgeFilter(value.species) ? (
        <ChoiceChips
          label={t('adoption.filterAge')}
          options={[
            { value: -1, label: t('adoption.filterAnyAge') },
            ...Object.values(AdoptionAgeBand).map((band) => ({
              value: band as number,
              label: tEnum('adoptionAgeBand', band, ''),
            })),
          ]}
          value={value.ageBand ?? -1}
          onChange={(band) => set({ ageBand: band == null || band < 0 ? null : band })}
        />
      ) : null}
      <ChoiceChips
        label={t('adoption.filterSize')}
        options={[
          { value: -1, label: t('adoption.filterAnySize') },
          ...Object.values(AdoptionSize).map((size) => ({
            value: size as number,
            label: tEnum('adoptionSize', size, ''),
          })),
        ]}
        value={value.size ?? -1}
        onChange={(size) => set({ size: size == null || size < 0 ? null : size })}
      />
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
          {t('adoption.filterCity')}
        </Text>
        <TextInput
          accessibilityLabel={t('adoption.filterCity')}
          value={value.city}
          onChangeText={(city) => set({ city })}
          placeholder={t('adoption.filterCityPlaceholder')}
          placeholderTextColor={placeholderColor}
          maxLength={100}
          className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${borderColor}`}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 44,
        }}>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: hex.text }}>
          {t('adoption.filterAvailableOnly')}
        </Text>
        <Switch
          accessibilityLabel={t('adoption.filterAvailableOnly')}
          value={value.availableOnly}
          onValueChange={(availableOnly) => set({ availableOnly })}
          trackColor={{ true: BRAND_GREEN, false: hex.border }}
        />
      </View>
    </View>
  );
}
