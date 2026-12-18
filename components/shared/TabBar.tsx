import React from 'react';
import { View, TouchableOpacity, Text } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { useResponsive } from '../../hooks/useResponsive';
import { useBottomInset } from '../../hooks/useSafeAreaSpacing';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { tabBarItems } from '../../navigation/navItems';

/**
 * The phone design's bottom navigation.
 *
 * **Renders nothing above 768px**, where `AppShell`'s sidebar is the navigation instead — two
 * navigations on one screen is the obvious failure mode of running both designs from one tree.
 *
 * The destinations come from `navigation/navItems.ts`, shared with the sidebar, so the two bars
 * cannot list different routes or gate them differently by role.
 *
 * ## Mounted by the navigator, not by each screen
 *
 * This is the tab navigator's `tabBar`, so exactly one of these exists. It used to be five —
 * every tab screen passed `footer={<TabBar />}` — which was harmless while tab switches were an
 * instant cut, and stopped being harmless the moment they became a slide: a bar that lives
 * *inside* a scene slides with it, so switching tabs would have dragged the navigation off the
 * screen along with the page. Mounted here it sits above the scenes and stays put while they
 * move. It still positions itself absolutely, so it overlays the content exactly as it did from
 * inside a screen and costs the scenes no height.
 */
type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/** The filled glyph for the selected tab, the outline one otherwise. */
function tabIcon(name: IoniconName, selected: boolean): IoniconName {
  const base = String(name).replace(/-outline$/, '');
  return (selected ? base : `${base}-outline`) as IoniconName;
}

export default function TabBar({
  state,
  navigation: tabNavigation,
}: Partial<BottomTabBarProps> = {}) {
  // The navigator hands us its OWN navigation object, and that is the one that can reach the
  // tab routes. `useNavigation()` cannot: the `tabBar` renders outside every tab scene, so the
  // nearest navigation context is the root stack's — the one that owns `MainTabs` — where no
  // tab name exists. Navigating to a route a navigator doesn't have is not an error, just a
  // dev-only warning and a bar that does nothing when tapped. The hook stays as the fallback
  // for a bare render (tests), where it resolves to a tab screen's own navigation.
  const screenNavigation = useNavigation();
  const navigation: any = tabNavigation ?? screenNavigation;
  const route = useRoute();
  const { isDarkMode, cardBg: bgColor, borderColor, linkText } = useThemeColors();
  const { isMobile } = useResponsive();
  const bottomInset = useBottomInset();
  const { isPartner, isAdmin, isProviderProfile, isLoggedIn } = useAuth();
  const { t } = useLocale();

  // From the navigator we are handed the tab state; rendered bare (tests, and any screen that
  // still mounts one) the enclosing route is the next best answer.
  const currentRoute = state ? state.routes[state.index]?.name : route.name;

  const inactiveColor = isDarkMode ? '#6B7280' : '#9CA3AF';
  const inactiveTextColor = isDarkMode ? 'text-gray-500' : 'text-gray-400';

  if (!isMobile) return null;

  // At most MAX_TABS: an account that would get more moves its optional tabs (Community) to the
  // Profile menu (B22). The sidebar lists every primary item.
  const tabs = tabBarItems({ isPartner, isAdmin, isProviderProfile, isGuest: !isLoggedIn });

  return (
    <View
      accessibilityRole="tablist"
      className={`absolute bottom-0 left-0 right-0 ${bgColor} border-t ${borderColor}`}
      // Android has drawn edge-to-edge since Expo SDK 54, so the system navigation bar is painted
      // OVER the app rather than beside it. Without this the tab labels sit under it — barely
      // noticeable behind a gesture pill (~16–24dp), badly wrong behind three-button navigation
      // (~48dp). It is the number that changes when you swap handsets. The bar's background
      // extends into the inset, so the strip behind the system buttons stays the bar's colour
      // rather than showing the screen scrolling past underneath.
      style={{ paddingBottom: bottomInset }}>
      <View className="flex-row items-center justify-around py-2">
        {tabs.map((tab) => {
          const isSelected = currentRoute === tab.route;
          return (
            <TouchableOpacity
              key={tab.route}
              className="flex-1 items-center py-1.5"
              activeOpacity={0.8}
              // `selected` is what tells a screen reader which tab you are on — without it every
              // tab announces identically and the current one is indistinguishable.
              accessibilityRole="tab"
              accessibilityLabel={t(tab.labelKey)}
              accessibilityState={{ selected: isSelected }}
              // Plain `navigate` (not the shell's ref helper): `navigation` is MainTabs's own
              // object either way, so the tab name resolves without addressing a parent.
              onPress={() => navigation.navigate(tab.route, tab.params)}>
              {/* Active tab: filled glyph on a soft pill; the rest outline — the current phone
                  convention (Material 3 / iOS), and it keeps the bar consistent even though
                  navItems mixes filled and outline names for the sidebar's sake. */}
              <View
                className={`items-center justify-center rounded-full px-5 py-1 ${
                  isSelected ? (isDarkMode ? 'bg-brand-500/20' : 'bg-brand-50') : ''
                }`}>
                <Ionicons
                  name={tabIcon(tab.icon, isSelected)}
                  size={22}
                  color={isSelected ? BRAND_GREEN : inactiveColor}
                />
              </View>
              {/* One line, shrinking a little before it would wrap: "Сообщество" at 12px is about
                  70px in a 72px column at 360px with five tabs. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                className={`mt-1 text-xs ${isSelected ? `font-semibold ${linkText}` : inactiveTextColor}`}>
                {t(tab.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
