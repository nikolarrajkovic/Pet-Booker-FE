import React from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export type CommunityQuickAction = {
  key: string;
  icon: IoniconName;
  label: string;
  /** Set when the action is a plain link (the web then gets a real `<a href>`). */
  href?: string;
  onPress: (event?: GestureResponderEvent) => void;
};

/**
 * The hub's shortcuts under the area cards ("List an animal", "Start a topic", the agreement).
 * They wrap, two to a row at 360px, each at least 44px tall.
 *
 * Styled through `style` alone: NativeWind drops a function `style` on a Pressable that also has a
 * `className`, which took the 44px minimum and the hover border with it.
 */
export default function CommunityQuickActions({ actions }: { actions: CommunityQuickAction[] }) {
  const { hex } = useThemeColors();
  if (actions.length === 0) return null;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
      {actions.map((action) => (
        <Pressable
          key={action.key}
          {...({ href: action.href } as object)}
          onPress={action.onPress}
          accessibilityRole={action.href ? 'link' : 'button'}
          accessibilityLabel={action.label}
          style={({ hovered, pressed }: any) => ({
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 44,
            paddingHorizontal: 16,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: hovered ? BRAND_GREEN : hex.border,
            backgroundColor: hex.card,
            opacity: pressed ? 0.8 : 1,
            cursor: 'pointer',
          })}>
          <Ionicons name={action.icon} size={18} color={BRAND_GREEN} />
          <Text style={{ marginLeft: 8, fontSize: 14, fontWeight: '600', color: hex.text }}>
            {action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
