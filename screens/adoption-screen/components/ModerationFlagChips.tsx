import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { AdoptionModerationFlag } from '../../../services/adoption-listings';

const KNOWN: readonly number[] = Object.values(AdoptionModerationFlag);

/**
 * The bits of a listing's `moderationFlags` (admins only), each a label: the scanner's reasons to
 * look twice (sale terms, contact details, an exotic species, repeated releases, a dog or cat
 * not microchipped). Bits the app doesn't know yet read "Flagged", once.
 */
export function flagLabels(
  tEnum: ReturnType<typeof useLocale>['tEnum'],
  flagOther: string,
  flags: number | null | undefined
): string[] {
  if (!flags) return [];
  const labels = KNOWN.filter((bit) => (flags & bit) !== 0).map((bit) =>
    tEnum('adoptionModerationFlag', bit, flagOther)
  );
  const unknown = KNOWN.reduce((rest, bit) => rest & ~bit, flags);
  if (unknown !== 0) labels.push(flagOther);
  return labels;
}

export default function ModerationFlagChips({
  flags,
  compact = false,
}: {
  flags: number | null | undefined;
  compact?: boolean;
}) {
  const { t, tEnum } = useLocale();
  const labels = flagLabels(tEnum, t('admin.flagOther'), flags);
  if (labels.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {labels.map((label) => (
        <View
          key={label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: compact ? 2 : 4,
            borderRadius: 999,
            backgroundColor: '#FEF3C7',
          }}>
          <Ionicons name="flag-outline" size={12} color="#92400E" />
          <Text style={{ fontSize: 12, fontWeight: '600', color: '#92400E' }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}
