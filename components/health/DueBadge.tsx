import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../context/LocaleContext';
import { useThemeColors } from '../../hooks/useThemeColors';
import { PetHealthDueState } from '../../services/pet-health-records';
import type { TranslationKey } from '../../i18n';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

type Look = { icon: IoniconName; labelKey: TranslationKey; fg: string; bg: string; darkBg: string };

const LOOKS: Record<number, Look> = {
  [PetHealthDueState.Overdue]: {
    icon: 'alert-circle',
    labelKey: 'health.dueOverdue',
    fg: '#B91C1C',
    bg: '#FEE2E2',
    darkBg: '#3a1f24',
  },
  [PetHealthDueState.DueSoon]: {
    icon: 'alarm-outline',
    labelKey: 'health.dueSoon',
    fg: '#B45309',
    bg: '#FEF3C7',
    darkBg: '#3a2f17',
  },
  [PetHealthDueState.Upcoming]: {
    icon: 'calendar-outline',
    labelKey: 'health.dueUpcoming',
    fg: '#4B5563',
    bg: '#F3F4F6',
    darkBg: '#243447',
  },
  [PetHealthDueState.Done]: {
    icon: 'checkmark-circle',
    labelKey: 'health.dueDone',
    fg: '#15803D',
    bg: '#DCFCE7',
    darkBg: '#16301f',
  },
};

/**
 * A due item's state, as the API worked it out (`dueState`): words and an icon, never colour
 * alone. Nothing for a record with no due date.
 */
export default function DueBadge({ state }: { state: number | null | undefined }) {
  const { t } = useLocale();
  const { isDarkMode } = useThemeColors();
  const look = state == null ? undefined : LOOKS[state];
  if (!look) return null;
  const fg = isDarkMode && look.fg === '#4B5563' ? '#D1D5DB' : look.fg;

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
        backgroundColor: isDarkMode ? look.darkBg : look.bg,
      }}>
      <Ionicons name={look.icon} size={13} color={fg} />
      <Text style={{ marginLeft: 4, fontSize: 12, fontWeight: '600', color: fg }}>
        {t(look.labelKey)}
      </Text>
    </View>
  );
}
