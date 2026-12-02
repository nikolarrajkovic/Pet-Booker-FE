import React from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

type CommunityAreaCardProps = {
  icon: IoniconName;
  title: string;
  body: string;
  /** Counts under the body ("2 new requests"), added by each area once it has them. */
  lines?: string[];
  /** The web address the card opens, so it can be opened in a new tab like any link. */
  href?: string;
  onPress: (event?: GestureResponderEvent) => void;
  accessibilityLabel?: string;
};

/**
 * One Community area on the hub. The whole card is a single link — it holds no button of its own,
 * so a click anywhere on it does one thing.
 *
 * Styled through `style` alone: NativeWind drops a function `style` on a Pressable that also has a
 * `className`, and the hover border lives in that function.
 */
export default function CommunityAreaCard({
  icon,
  title,
  body,
  lines = [],
  href,
  onPress,
  accessibilityLabel,
}: CommunityAreaCardProps) {
  const { isDarkMode, hex } = useThemeColors();

  return (
    <Pressable
      {...({ href } as object)}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ hovered, pressed }: any) => ({
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: hovered ? BRAND_GREEN : hex.border,
        backgroundColor: hex.card,
        opacity: pressed ? 0.8 : 1,
        cursor: 'pointer',
      })}>
      {/* brand-50 on light, the card-on-card tint on dark (as the Profile menu's icon tiles). */}
      <View
        style={{
          width: 48,
          height: 48,
          marginRight: 16,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isDarkMode ? '#243447' : '#E6FAF0',
        }}>
        <Ionicons name={icon} size={24} color={BRAND_GREEN} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: hex.text }}>{title}</Text>
        <Text style={{ marginTop: 2, fontSize: 14, color: hex.subtext }}>{body}</Text>
        {lines.map((line) => (
          <Text
            key={line}
            style={{ marginTop: 4, fontSize: 14, fontWeight: '600', color: BRAND_GREEN }}>
            {line}
          </Text>
        ))}
      </View>
      <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
    </Pressable>
  );
}
