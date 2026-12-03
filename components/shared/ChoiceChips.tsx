import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useResponsive } from '../../hooks/useResponsive';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export type ChoiceOption<T> = { value: T; label: string; icon?: IoniconName };

type CommonProps<T> = {
  label?: string;
  required?: boolean;
  hint?: string;
  options: readonly ChoiceOption<T>[];
  disabled?: boolean;
  /** Shown under the chips in red, and outlines them. */
  error?: string;
};

type SingleProps<T> = CommonProps<T> & {
  value: T | null;
  onChange: (value: T | null) => void;
  /** Pressing the chosen chip again clears the choice. */
  allowClear?: boolean;
};

type MultiProps<T> = CommonProps<T> & {
  value: readonly T[];
  onChange: (value: T[]) => void;
};

/**
 * A row of choice chips that wraps on every width: the one shared look for "pick one of these"
 * (`ChoiceChips`, radio semantics) and "pick any of these" (`MultiChoiceChips`, toggle buttons).
 * At least 44 px tall on phones, a hover state on the web. The app grew three local copies of this
 * before it was shared; adoption needs it in about twenty places, and health records and the forum
 * can use it too.
 */
export function ChoiceChips<T extends string | number | boolean>({
  value,
  onChange,
  allowClear,
  ...rest
}: SingleProps<T>) {
  return (
    <ChipGroup
      {...rest}
      role="radio"
      isChosen={(v) => v === value}
      onPick={(v) => onChange(v === value ? (allowClear ? null : v) : v)}
    />
  );
}

export function MultiChoiceChips<T extends string | number | boolean>({
  value,
  onChange,
  ...rest
}: MultiProps<T>) {
  return (
    <ChipGroup
      {...rest}
      role="button"
      isChosen={(v) => value.includes(v)}
      onPick={(v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])}
    />
  );
}

function ChipGroup<T extends string | number | boolean>({
  label,
  required,
  hint,
  options,
  disabled,
  error,
  role,
  isChosen,
  onPick,
}: CommonProps<T> & {
  role: 'radio' | 'button';
  isChosen: (value: T) => boolean;
  onPick: (value: T) => void;
}) {
  const { hex, isDarkMode } = useThemeColors();
  const { isWebLayout } = useResponsive();
  const chosenBg = isDarkMode ? '#123326' : '#E6FAF0';

  return (
    <View style={{ marginBottom: 16 }}>
      {label ? (
        <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
          {label}
          {required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        accessibilityRole={role === 'radio' ? 'radiogroup' : undefined}
        accessibilityLabel={label}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((option) => {
          const chosen = isChosen(option.value);
          const color = chosen ? (isDarkMode ? '#6EE7B7' : '#047857') : hex.text;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole={role}
              accessibilityState={
                role === 'radio' ? { checked: chosen, disabled } : { selected: chosen, disabled }
              }
              {...(role === 'radio' ? { 'aria-checked': chosen } : { 'aria-pressed': chosen })}
              disabled={disabled}
              onPress={() => onPick(option.value)}
              style={({ hovered }: any) => ({
                minHeight: isWebLayout ? 36 : 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                borderWidth: chosen ? 2 : 1,
                borderColor: chosen ? BRAND_GREEN : error ? '#EF4444' : hex.border,
                backgroundColor: chosen ? chosenBg : hovered && !disabled ? hex.inputBg : hex.card,
                opacity: disabled ? 0.6 : 1,
                ...(isWebLayout && !disabled ? { cursor: 'pointer' } : null),
              })}>
              {option.icon ? (
                <Ionicons name={option.icon} size={16} color={chosen ? color : hex.subtext} />
              ) : null}
              <Text style={{ fontSize: 14, fontWeight: chosen ? '600' : '400', color }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{error}</Text>
      ) : hint ? (
        <Text style={{ marginTop: 6, fontSize: 12, color: hex.subtext }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export default ChoiceChips;
