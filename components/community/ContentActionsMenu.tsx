import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SelectMenu from '../shared/SelectMenu';
import { useLocale } from '../../context/LocaleContext';
import { useThemeColors } from '../../hooks/useThemeColors';

export type ContentAction = { key: string; label: string; onPress: () => void };

type Props = {
  actions: ContentAction[];
  /**
   * `menu`: a 40px "more" button opening the actions (a phone header, a card). `header`: the same
   * on the green header, white. `links`: the actions as a row of text links (a web aside).
   */
  presentation?: 'menu' | 'header' | 'links';
};

/**
 * Report and Block on a piece of Community content (backend `docs/community/forum.md` §6.4,
 * `adoption-frontend.md` §6.5): one place for the button, the menu and the links, so a listing, a
 * request and a forum post offer them the same way. Renders nothing without actions.
 */
export default function ContentActionsMenu({ actions, presentation = 'menu' }: Props) {
  const { t } = useLocale();
  const { hex } = useThemeColors();
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;

  if (presentation === 'links') {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
        {actions.map((action) => (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            onPress={action.onPress}
            style={({ hovered }: any) => ({
              minHeight: 32,
              justifyContent: 'center',
              opacity: hovered ? 0.7 : 1,
            })}>
            <Text style={{ color: hex.subtext, fontSize: 13, fontWeight: '600' }}>
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }

  const onHeader = presentation === 'header';
  return (
    <View ref={anchor} collapsable={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('community.moreActions')}
        onPress={() => setOpen(true)}
        hitSlop={4}
        style={({ hovered }: any) => ({
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: onHeader
            ? 'rgba(255,255,255,0.2)'
            : hovered
              ? hex.inputBg
              : 'transparent',
        })}>
        <Ionicons name="ellipsis-horizontal" size={20} color={onHeader ? 'white' : hex.subtext} />
      </Pressable>
      <SelectMenu
        visible={open}
        onClose={() => setOpen(false)}
        anchor={anchor}
        title={t('community.moreActions')}
        align="end"
        minWidth={200}
        options={actions.map((action) => ({
          key: action.key,
          label: action.label,
          onSelect: action.onPress,
        }))}
      />
    </View>
  );
}
