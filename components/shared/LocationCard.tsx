import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PlaceMap from './PlaceMap';
import ResponsiveModal from './ResponsiveModal';
import { BRAND_GREEN, useThemeColors } from '../../hooks/useThemeColors';
import { useResponsive } from '../../hooks/useResponsive';
import { useTopInset, useBottomInset } from '../../hooks/useSafeAreaSpacing';
import { useLocale } from '../../context/LocaleContext';
import {
  addressLabel,
  addressToPoint,
  addressWithDetails,
  type GeoPoint,
} from '../../services/geocoding';
import { googleDirectionsUrl } from '../../services/route-path';
import { formatDistanceKm } from '../../services/distance';
import {
  PLACE_COLORS,
  areaName,
  mapShapes,
  type DrawnPlace,
  type MapPlace,
} from '../../services/place-map';
import type { AddressDto } from '../../services/service-providers';

export type LocationCardPlace = MapPlace & {
  /** Shown above the address when the card has more than one place ("Pickup", "Drop-off"). */
  label?: string;
};

export type LocationCardProps = {
  /** The places to show, first the main one; null and undefined entries are skipped. */
  places: (LocationCardPlace | null | undefined)[];
  /** Addresses with where in the building (a booking's own copy); the public pages say less. */
  detailed?: boolean;
  /** One line about where the service happens ("They come to you…"). */
  note?: string | null;
  /** Distance from the reader, when the screen knows it (a search row's head start). */
  distanceKm?: number | null;
  /** The larger map's title. */
  title?: string;
  /** The still map's height; 180 on a phone, 240 on the web design. */
  height?: number;
};

// A place geocoded once is not asked again while the app runs (several cards on one page, a page
// opened twice). Nominatim allows a request a second; this keeps the cards well inside that.
const geocoded = new Map<string, Promise<GeoPoint | null>>();
function geocodeOnce(address: AddressDto): Promise<GeoPoint | null> {
  const key = [address.line1, address.postalCode, address.city, address.country].join('|');
  let found = geocoded.get(key);
  if (!found) {
    found = addressToPoint(address).catch(() => null);
    geocoded.set(key, found);
  }
  return found;
}

/** The places with coordinates: known ones at once, the rest once geocoded (or dropped). */
function useDrawnPlaces(places: LocationCardPlace[]) {
  const key = JSON.stringify(places);
  const [resolved, setResolved] = useState<Record<string, GeoPoint | null>>({});
  useEffect(() => {
    let active = true;
    places
      .filter((p) => !p.point && p.address && !(p.id in resolved))
      .forEach((p) =>
        geocodeOnce(p.address!).then((point) => {
          if (active) setResolved((r) => ({ ...r, [p.id]: point }));
        })
      );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const drawn = places
    .map((p) => ({ ...p, point: p.point ?? resolved[p.id] ?? null }))
    .filter((p): p is LocationCardPlace & DrawnPlace => !!p.point);
  const pending = places.some((p) => !p.point && p.address && !(p.id in resolved));
  return { drawn, pending };
}

/**
 * Where something is, the way booking and delivery apps show it: a small map, the address under
 * it, and Directions; a tap opens a larger map you can move around. Approximate places (see the
 * privacy rule in `services/place-map.ts`) are a shaded area with the town's name and no street.
 * OpenStreetMap on every platform (`PlaceMap`). Used by the service, partner and booking pages.
 */
export default function LocationCard({
  places: given,
  detailed = false,
  note,
  distanceKm,
  title,
  height,
}: LocationCardProps) {
  const { t, language } = useLocale();
  const { isDarkMode, textColor, subtextColor, borderColor, cardBg, hex, linkText } =
    useThemeColors();
  const { isWebLayout } = useResponsive();
  const topInset = useTopInset();
  const bottomInset = useBottomInset();
  const [large, setLarge] = useState(false);

  const places = useMemo(
    () => given.filter((p): p is LocationCardPlace => !!p),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(given)]
  );
  const { drawn, pending } = useDrawnPlaces(places);
  const shapes = useMemo(
    () => mapShapes(drawn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(drawn)]
  );
  if (places.length === 0) return null;

  const mapHeight = height ?? (isWebLayout ? 240 : 180);
  const several = places.length > 1;

  const openDirections = (point: GeoPoint) =>
    Linking.openURL(googleDirectionsUrl(point.latitude, point.longitude)).catch(() => {});

  const placeText = (p: LocationCardPlace) =>
    p.precision === 'area'
      ? areaName(p.address)
        ? t('placeMap.around', { place: areaName(p.address) })
        : t('placeMap.approximateArea')
      : p.address
        ? detailed
          ? addressWithDetails(p.address, t)
          : addressLabel(p.address)
        : '';

  const rows = places.map((p) => {
    const point = drawn.find((d) => d.id === p.id)?.point ?? null;
    return (
      <View key={p.id} className="mt-3 flex-row items-start">
        {several ? (
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              marginTop: 4,
              backgroundColor: PLACE_COLORS[p.role],
            }}
          />
        ) : (
          <Ionicons
            name={p.precision === 'area' ? 'radio-button-on-outline' : 'location-outline'}
            size={18}
            color={BRAND_GREEN}
          />
        )}
        <View className="ml-2 flex-1">
          {p.label ? (
            <Text className={`text-xs font-semibold ${subtextColor}`}>{p.label}</Text>
          ) : null}
          <Text className={textColor}>{placeText(p)}</Text>
          {p.precision === 'area' ? (
            <Text className={`mt-0.5 text-xs ${subtextColor}`}>{t('placeMap.areaHint')}</Text>
          ) : null}
        </View>
        {p.precision === 'exact' && point ? (
          <TouchableOpacity
            accessibilityRole="link"
            accessibilityLabel={`${t('placeMap.directions')}: ${placeText(p)}`}
            onPress={() => openDirections(point)}
            hitSlop={8}
            className="ml-3 flex-row items-center">
            <Ionicons name="navigate-outline" size={16} color={BRAND_GREEN} />
            <Text className={`ml-1 text-sm font-semibold ${linkText}`}>
              {t('placeMap.directions')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  });

  const extraLines = (
    <>
      {note ? (
        <View className="mt-3 flex-row items-start">
          <Ionicons name="home-outline" size={16} color={hex.subtext} style={{ marginTop: 2 }} />
          <Text className={`ml-2 flex-1 text-sm ${subtextColor}`}>{note}</Text>
        </View>
      ) : null}
      {distanceKm != null && distanceKm > 0 ? (
        <View className="mt-2 flex-row items-center">
          <Ionicons name="walk-outline" size={16} color={hex.subtext} />
          <Text className={`ml-2 text-sm ${subtextColor}`}>
            {t('placeMap.distanceFromYou', { distance: formatDistanceKm(distanceKm, language) })}
          </Text>
        </View>
      ) : null}
    </>
  );

  return (
    <View>
      {drawn.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('placeMap.largerMap')}
          onPress={() => setLarge(true)}
          className={`overflow-hidden rounded-2xl border ${borderColor}`}
          style={{ height: mapHeight }}>
          <PlaceMap
            pins={shapes.pins}
            areas={shapes.areas}
            frame={shapes.frame}
            isDarkMode={isDarkMode}
          />
          <View
            pointerEvents="none"
            className="absolute right-2 top-2 flex-row items-center rounded-full bg-white px-3 py-1.5"
            style={{ elevation: 3, boxShadow: '0 1px 4px rgba(0,0,0,0.25)' } as any}>
            <Ionicons name="expand-outline" size={14} color={BRAND_GREEN} />
            <Text className="ml-1 text-xs font-semibold text-gray-900">
              {t('placeMap.largerMap')}
            </Text>
          </View>
        </Pressable>
      ) : pending ? (
        <View
          className={`items-center justify-center rounded-2xl border ${borderColor}`}
          style={{ height: mapHeight }}>
          <ActivityIndicator color={BRAND_GREEN} />
        </View>
      ) : null}
      {rows}
      {extraLines}

      <ResponsiveModal visible={large} onClose={() => setLarge(false)} dialogWidth={960}>
        <View
          className={`flex-row items-center justify-between border-b ${isWebLayout ? 'px-6' : 'px-4'} py-4 ${borderColor} ${cardBg}`}
          style={isWebLayout ? undefined : { paddingTop: topInset + 16 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className={`mr-3 flex-1 text-lg font-bold ${textColor}`}>
            {title ?? t('shared.location')}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={() => setLarge(false)}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full">
            <Ionicons name="close" size={24} color={hex.subtext} />
          </TouchableOpacity>
        </View>
        <View style={isWebLayout ? { height: 520 } : { flex: 1 }}>
          {large ? (
            <PlaceMap
              pins={shapes.pins}
              areas={shapes.areas}
              frame={shapes.frame}
              isDarkMode={isDarkMode}
              interactive
            />
          ) : null}
        </View>
        <ScrollView
          // The address list takes only what it needs; the map takes the rest of the sheet.
          style={isWebLayout ? undefined : { flexGrow: 0, maxHeight: 220 }}
          contentContainerStyle={{
            paddingHorizontal: isWebLayout ? 24 : 16,
            paddingTop: 4,
            paddingBottom: 16 + (isWebLayout ? 0 : bottomInset),
          }}>
          {rows}
          {extraLines}
        </ScrollView>
      </ResponsiveModal>
    </View>
  );
}
