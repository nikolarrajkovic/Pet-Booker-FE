import React, { useRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocale } from '../../../context/LocaleContext';
import { useResponsive } from '../../../hooks/useResponsive';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { FORUM_CATEGORIES } from '../../../services/forum';

type Props = {
  /** null = every category. */
  value: number | null;
  onChange: (category: number | null) => void;
};

/**
 * "All" and the eleven categories (forum.md §6.3): one row that scrolls sideways on the phone and
 * wraps on the web. Each chip announces whether it is the chosen one (`aria-pressed`). On the
 * phone the row scrolls to the chosen chip once it is laid out, so a link to `?category=10` shows
 * which category is open.
 */
export default function CategoryChips({ value, onChange }: Props) {
  const { t, tEnum } = useLocale();
  const { isWebLayout } = useResponsive();
  const { hex } = useThemeColors();
  const scrollRef = useRef<ScrollView>(null);
  // Once per chosen value: scrolling again on every layout would fight the member's own swipe.
  const scrolledTo = useRef<number | null | undefined>(undefined);
  const reveal = (chosenValue: number | null, x: number) => {
    if (scrolledTo.current === chosenValue) return;
    scrolledTo.current = chosenValue;
    scrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: false });
  };

  const chip = (
    key: string,
    label: string,
    chosen: boolean,
    onPress: () => void,
    chipValue: number | null
  ) => (
    <Pressable
      key={key}
      onLayout={chosen ? (e) => reveal(chipValue, e.nativeEvent.layout.x) : undefined}
      accessibilityRole="button"
      aria-pressed={chosen}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      style={({ hovered }: any) => ({
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: 20,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: chosen ? BRAND_GREEN : hex.border,
        backgroundColor: chosen ? BRAND_GREEN : hovered ? hex.inputBg : 'transparent',
      })}>
      <Text style={{ color: chosen ? ON_BRAND_GREEN : hex.text, fontSize: 14, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );

  const chips = [
    chip('all', t('forum.allCategories'), value == null, () => onChange(null), null),
    ...FORUM_CATEGORIES.map((c) =>
      chip(String(c), tEnum('forumCategory', c), value === c, () => onChange(c), c)
    ),
  ];

  if (isWebLayout) {
    return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>;
  }
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
      {chips}
    </ScrollView>
  );
}
