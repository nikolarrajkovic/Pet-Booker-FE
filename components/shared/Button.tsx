import React from 'react';
import { TouchableOpacity, Text, View, ViewStyle, type GestureResponderEvent } from 'react-native';
import { useThemeColors } from '../../hooks/useThemeColors';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
type IconPosition = 'left' | 'right' | 'center';

type Props = {
  text?: string;
  children?: React.ReactNode;
  onPress: (event?: GestureResponderEvent) => void;
  /**
   * The page it opens, on the web (`linkTo` gives both this and `onPress`): the button is then a
   * real link, which Ctrl/Cmd or middle click opens in a new tab.
   */
  href?: string;
  icon?: React.ReactNode;
  iconPosition?: IconPosition;
  variant?: ButtonVariant;
  className?: string;
  style?: ViewStyle;
  disabled?: boolean;
  activeOpacity?: number;
  /**
   * What a screen reader announces. Defaults to `text`, which covers most buttons — pass it
   * explicitly for an ICON-ONLY button, where there is no text to fall back to and the control
   * would otherwise be announced as an unlabelled button.
   */
  accessibilityLabel?: string;
  /** Longer explanation of what happens on activation, when the label alone is ambiguous. */
  accessibilityHint?: string;
  /**
   * For a button that is one side of a toggle (List / Map): whether it is the active one.
   * Announced as pressed — react-native-web reads `aria-pressed`, not `accessibilityState`.
   */
  selected?: boolean;
};

/**
 * The filled variants keep the brand green and write on it in dark green: white on the brand
 * green was 2.2:1, and on the primary's former `brand-600` 3.1:1, under the 4.5:1 text needs
 * (review 2026-12-16, T22). An icon passed to a filled button takes `ON_BRAND_GREEN`. The outline
 * and ghost labels take the theme's link green, which is lighter in dark mode.
 */
function variantClasses(variant: ButtonVariant, linkText: string, linkBorder: string) {
  switch (variant) {
    case 'primary':
      return { box: 'bg-brand-500', text: 'text-brand-900' };
    case 'secondary':
      return { box: 'bg-brand-100', text: 'text-brand-900' };
    case 'outline':
      return { box: `border-2 ${linkBorder}`, text: linkText };
    case 'ghost':
      return { box: 'bg-transparent', text: linkText };
  }
}

export default function Button({
  text,
  children,
  onPress,
  icon,
  iconPosition = 'left',
  variant = 'primary',
  className = '',
  style,
  disabled = false,
  activeOpacity = 0.7,
  accessibilityLabel,
  accessibilityHint,
  selected,
  href,
}: Props) {
  const { linkText, linkBorder } = useThemeColors();
  const { box: variantClass, text: textColorClass } = variantClasses(variant, linkText, linkBorder);
  const isDisabled = disabled;

  const renderContent = () => {
    if (icon && iconPosition !== 'center') {
      return (
        <View className="flex-row items-center justify-center gap-2">
          {iconPosition === 'left' && icon}
          {text && <Text className={`font-semibold ${textColorClass}`}>{text}</Text>}
          {children && <View>{children}</View>}
          {iconPosition === 'right' && icon}
        </View>
      );
    }

    if (icon && iconPosition === 'center') {
      return icon;
    }

    return (
      <>
        {text && <Text className={`font-semibold ${textColorClass}`}>{text}</Text>}
        {children && children}
      </>
    );
  };

  return (
    <TouchableOpacity
      {...({ href } as object)}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={activeOpacity}
      // A TouchableOpacity renders as a plain <div> on web with no role and no name, so every
      // button in the app was invisible to assistive tech and unreachable by keyboard. `role`
      // makes it a button; the label falls back to the visible text so callers get this for free.
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, selected }}
      aria-pressed={selected}
      style={style}
      className={`items-center justify-center rounded-xl px-4 py-3 ${variantClass} ${
        isDisabled ? 'opacity-50' : ''
      } ${className}`}>
      {renderContent()}
    </TouchableOpacity>
  );
}
