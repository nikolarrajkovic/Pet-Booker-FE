import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsive } from '../../../hooks/useResponsive';
import { useThemeColors } from '../../../hooks/useThemeColors';

type Props = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  /** The badge text ("3 new"); nothing when absent. */
  badge?: string | null;
  onPress: () => void;
};

/**
 * One quick action on the Admin Dashboard: an icon, a title, a line under it and an optional
 * badge, sized like the tiles beside it (two per row on a phone, four on the web).
 */
export default function QuickActionTile({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  badge,
  onPress,
}: Props) {
  const { hex } = useThemeColors();
  const { isWebLayout } = useResponsive();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      activeOpacity={0.8}
      onPress={onPress}
      style={{
        width: isWebLayout ? '23%' : '47.5%',
        minWidth: isWebLayout ? 170 : undefined,
        flexGrow: isWebLayout ? 1 : 0,
        backgroundColor: hex.card,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: hex.border,
        alignItems: 'flex-start',
      }}>
      <View style={{ position: 'relative', marginBottom: 12, alignSelf: 'stretch' }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            backgroundColor: iconBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name={icon} size={24} color={iconColor} />
        </View>
        {badge ? (
          <View
            style={{
              position: 'absolute',
              top: -6,
              right: 0,
              backgroundColor: '#F97316',
              borderRadius: 10,
              paddingHorizontal: 6,
              paddingVertical: 2,
            }}>
            <Text numberOfLines={1} style={{ color: 'white', fontSize: 10, fontWeight: '700' }}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: hex.text, fontSize: 14, fontWeight: '700' }}>{title}</Text>
      <Text style={{ color: hex.subtext, fontSize: 12, marginTop: 2 }}>{subtitle}</Text>
    </TouchableOpacity>
  );
}
