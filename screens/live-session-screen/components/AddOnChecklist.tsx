import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AddressDto } from '../../../services/service-providers';
import { useLocale } from '../../../context/LocaleContext';

import { BRAND_GREEN, themeColors } from '../../../hooks/useThemeColors';
export type AddOnItem = {
  /**
   * `'pickup'` / `'dropoff'` are the two travel tasks — those keys are meaningful, because
   * completion state and the map target are tracked per LEG, not per extra (several extras can
   * involve the same journey, and a round-trip extra involves both). Any other key is an
   * informational, non-toggleable row and is unique per extra.
   */
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  completed: boolean;
  /** When the partner marked it done, as the server saved it (a real instant). */
  completedAt?: string | null;
  /** Secondary line, e.g. the pickup/drop-off address — "where to go". */
  detail?: string;
  /**
   * Whether the partner can mark this complete (gates End Service). Pickup/
   * Drop-off are toggleable tasks; Special Needs is informational only.
   */
  toggleable?: boolean;
  /** Destination for the "Directions" action (pickup/drop-off location). */
  address?: AddressDto;
};

type Props = {
  items: AddOnItem[];
  /** Partner taps a row to toggle completion. Omitted/undefined ⇒ read-only (user). */
  onToggle?: (key: AddOnItem['key']) => void;
  /**
   * Partner taps "Show on map" to route the inline live map to the add-on's
   * location. Shown only for rows that carry an `address`. Omitted ⇒ no
   * show-on-map affordance (user, or partner before the service starts).
   */
  onDirections?: (key: AddOnItem['key']) => void;
  /** The row whose location is currently being resolved (shows a spinner). */
  directionsLoadingKey?: AddOnItem['key'] | null;
  /** The row currently routed on the inline map — rendered as the active pick. */
  selectedKey?: AddOnItem['key'] | null;
  readOnly?: boolean;
  isDarkMode: boolean;
  cardBg: string;
  textColor: string;
  subtextColor: string;
  borderColor: string;
};

/**
 * Selected add-ons for a live session. Pickup / Drop-off are completion tasks —
 * the partner marks each complete before the service can be ended (the parent
 * gates the End button on these); each shows its address so the provider knows
 * where to go. Special Needs is shown as an informational row (not toggleable).
 * Each stop is saved with its time when marked (app review 2026-11-13, finding 27), so both sides
 * read "Done at 10:12" and a reload keeps it.
 */
export default function AddOnChecklist({
  items,
  onToggle,
  onDirections,
  directionsLoadingKey,
  selectedKey,
  readOnly,
  isDarkMode,
  cardBg,
  textColor,
  subtextColor,
  borderColor,
}: Props) {
  const { hex } = themeColors(isDarkMode);
  const { t } = useLocale();
  if (items.length === 0) return null;

  return (
    <View className={`${cardBg} rounded-2xl border ${borderColor} overflow-hidden`}>
      {items.map((item, index) => {
        const done = item.completed;
        const toggleable = item.toggleable !== false;
        const rowReadOnly = readOnly || !toggleable;
        const doneAt = item.completedAt ? new Date(item.completedAt) : null;
        const statusText = toggleable
          ? done
            ? doneAt && !isNaN(doneAt.getTime())
              ? t('liveSession.completedAt', {
                  time: doneAt.toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  }),
                })
              : t('liveSession.completed')
            : readOnly
              ? t('liveSession.inProgressStatus')
              : t('liveSession.tapToComplete')
          : t('liveSession.requested');
        return (
          <View
            key={item.key}
            className={`px-4 py-4 ${index < items.length - 1 ? `border-b ${borderColor}` : ''}`}>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={rowReadOnly ? 1 : 0.7}
              disabled={rowReadOnly}
              onPress={() => onToggle?.(item.key)}
              className="flex-row items-center">
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                  backgroundColor: done ? '#E8F5EF' : isDarkMode ? '#243447' : '#F3F4F6',
                }}>
                <Ionicons name={item.icon} size={20} color={done ? BRAND_GREEN : '#9CA3AF'} />
              </View>
              <View className="flex-1">
                <Text className={`text-base font-semibold ${textColor}`}>{item.label}</Text>
                {item.detail ? (
                  <Text className={`text-xs ${subtextColor} mt-0.5`}>{item.detail}</Text>
                ) : null}
                <Text className={`text-xs ${subtextColor} mt-0.5`}>{statusText}</Text>
              </View>
              {toggleable ? (
                <Ionicons
                  name={done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={26}
                  color={done ? BRAND_GREEN : isDarkMode ? '#4B5563' : '#D1D5DB'}
                />
              ) : (
                <Ionicons
                  name="information-circle-outline"
                  size={24}
                  color={isDarkMode ? '#6B7280' : '#9CA3AF'}
                />
              )}
            </TouchableOpacity>
            {onDirections && item.address
              ? (() => {
                  const selected = selectedKey === item.key;
                  return (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => onDirections(item.key)}
                      disabled={directionsLoadingKey === item.key}
                      activeOpacity={0.7}
                      className="ml-[52px] mt-2 flex-row items-center self-start rounded-lg px-2.5 py-1.5"
                      style={{
                        backgroundColor: selected
                          ? BRAND_GREEN
                          : isDarkMode
                            ? '#243447'
                            : '#E6FAF0',
                      }}>
                      {directionsLoadingKey === item.key ? (
                        <ActivityIndicator
                          size="small"
                          color={selected ? '#ffffff' : BRAND_GREEN}
                        />
                      ) : (
                        <>
                          <Ionicons
                            name={selected ? 'navigate' : 'navigate-outline'}
                            size={14}
                            color={selected ? '#ffffff' : '#00A85A'}
                          />
                          <Text
                            className="ml-1 text-xs font-bold"
                            style={{ color: selected ? '#ffffff' : hex.link }}>
                            {selected ? t('liveSession.onMap') : t('liveSession.showOnMap')}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  );
                })()
              : null}
          </View>
        );
      })}
    </View>
  );
}
