import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { createWebMap, type LatLng, type WebMap } from '../../services/web-map';
import { useLocale } from '../../context/LocaleContext';
import type { GeoPoint } from '../../services/geocoding';
import { PLACE_ZOOM, type PlaceMapProps } from './placeMapTypes';

export type { PlaceMapPin, PlaceMapArea, PlaceMapProps } from './placeMapTypes';
export { PLACE_ZOOM } from './placeMapTypes';

const latLng = (p: GeoPoint): LatLng => ({ lat: p.latitude, lng: p.longitude });

/**
 * Web build of `PlaceMap`: Leaflet on OpenStreetMap through `services/web-map.ts`, rebuilt when
 * what it shows changes (a card's places are few and settle once geocoded).
 */
export default function PlaceMap({
  pins,
  areas = [],
  frame,
  interactive = false,
  isDarkMode,
  style,
}: PlaceMapProps) {
  const { language } = useLocale();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const shown = JSON.stringify([pins, areas, frame, interactive, isDarkMode]);

  useEffect(() => {
    if (!container || frame.length === 0) return;
    let cancelled = false;
    let created: WebMap | null = null;
    createWebMap(container, {
      center: latLng(frame[0]),
      zoom: PLACE_ZOOM,
      language,
      isDarkMode,
      interactive,
    }).then((map) => {
      if (cancelled) {
        map.destroy();
        return;
      }
      created = map;
      areas.forEach((a) =>
        map.addArea({ center: latLng(a.center), radiusMeters: a.radiusMeters, color: a.color })
      );
      pins.forEach((p) =>
        map.addMarker({
          position: latLng(p.point),
          visual: { kind: 'pin', color: p.color },
          title: p.title,
        })
      );
      if (frame.length === 1) map.setCenter(latLng(frame[0]), PLACE_ZOOM);
      else map.fitBounds(frame.map(latLng), 32);
    });
    return () => {
      cancelled = true;
      created?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, shown, language]);

  return (
    <View style={[{ flex: 1, overflow: 'hidden' }, style]}>
      <div
        ref={setContainer}
        // A still map takes no clicks, so a click anywhere on it reaches the card around it.
        style={{ width: '100%', height: '100%', pointerEvents: interactive ? 'auto' : 'none' }}
      />
    </View>
  );
}
