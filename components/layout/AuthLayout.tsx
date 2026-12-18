import React, { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useResponsive } from '../../hooks/useResponsive';
import { useTopInset, useBottomInset } from '../../hooks/useSafeAreaSpacing';
import PatternBackground from '../shared/PatternBackground';
import BrandMark from '../shared/BrandMark';
import { usePageGutter } from '../../hooks/usePageGutter';

type AuthLayoutProps = {
  /** Big line in the brand band — the app name, or the screen's purpose. */
  title: string;
  /** Supporting line under it. */
  subtitle?: string;
  /** The form. */
  children: ReactNode;
};

/**
 * The shell for the signed-out screens: Login, Register, Verify Email.
 *
 * These are the only screens with **no `AppShell` around them** — there is no navigation to offer
 * someone who is not signed in, so a sidebar would be a column of dead links. They therefore have
 * to do their own centring, which is why this exists rather than the screens reaching for
 * `ScreenLayout`.
 *
 * - **Mobile** — exactly what ships today: the green brand band across the top with a rounded
 *   bottom edge, and the form scrolling beneath it.
 * - **Web** — the band and the form become one **centred card**. A sign-in form stretched across
 *   a 1440px window, with a green band the full width of the monitor and two inputs running the
 *   whole way across, is the most obvious "phone app in a browser" tell in the product — and it
 *   is the first screen anybody sees.
 *
 * The band is drawn **here rather than passed in**, because its shape differs between the two
 * designs: the rounded bottom edge exists to sit against the top of a phone screen, and inside a
 * card it reads as a detached green panel floating above the fields. Owning it here also means
 * the brand block cannot drift between the three screens.
 */
export default function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  const { isDarkMode, bgColor, hex, borderColor } = useThemeColors();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();

  const bandBg = isDarkMode ? 'bg-[#1a2332]' : 'bg-brand-500';
  // Dark green on the brand green: white was 2.2:1 (review 2026-12-16, T22).
  const bandText = isDarkMode ? 'text-white' : 'text-brand-900';

  const band = (
    <View
      className={`${bandBg} items-center ${gutter.px} ${
        isWebLayout ? 'pb-8 pt-10' : 'rounded-b-3xl pb-12'
      }`}
      // The band runs to the top of the window so the brand colour fills the status bar, and pads
      // its content below it. Fixed at 64pt before, which cleared a 24pt status bar and not much
      // more; inside a card on the web design there is no status bar to clear.
      style={isWebLayout ? undefined : { paddingTop: topInset + 40 }}>
      {/* The plate was already here for the paw; the mark needs it for a reason of its own —
          half of it is light green and would sink into the band. See BrandMark. */}
      <BrandMark
        size={80}
        radius={16}
        plated
        style={{
          marginBottom: 16,
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}
      />
      <Text className={`text-2xl font-bold ${bandText}`}>{title}</Text>
      {!!subtitle && (
        <Text className={`mt-1 ${isDarkMode ? 'text-gray-400' : 'text-brand-900'}`}>
          {subtitle}
        </Text>
      )}
    </View>
  );

  if (!isWebLayout) {
    return (
      <View className={`flex-1 ${bgColor}`}>
        {/* Styled, not classed: this comes from react-native-keyboard-controller, which
            NativeWind does not process, so a `className` here is dropped without a warning. */}
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, minHeight: 0 }}>
          {band}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingHorizontal: gutter.value,
              paddingTop: 32,
              paddingBottom: 40 + bottomInset,
            }}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <PatternBackground style={{ backgroundColor: hex.bg }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
        }}
        keyboardShouldPersistTaps="handled">
        <View
          className={`border ${borderColor} overflow-hidden rounded-3xl`}
          style={{
            width: '100%',
            maxWidth: 440,
            backgroundColor: hex.card,
            shadowColor: '#000',
            shadowOpacity: 0.08,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 8 },
          }}>
          {band}
          <View style={{ padding: 24 }}>{children}</View>
        </View>
      </ScrollView>
    </PatternBackground>
  );
}
