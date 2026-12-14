import type { StyleProp, ViewStyle } from 'react-native';
import type { GeoPoint } from '../../services/geocoding';

// What both builds of PlaceMap share. It lives in its own module because `./PlaceMap` resolves to
// `PlaceMap.web.tsx` itself in the web bundle: importing a value from there re-exported the web
// file into itself and overflowed the stack.

export type PlaceMapPin = { id: string; point: GeoPoint; color: string; title?: string };
export type PlaceMapArea = { id: string; center: GeoPoint; radiusMeters: number; color: string };

export type PlaceMapProps = {
  pins: PlaceMapPin[];
  areas?: PlaceMapArea[];
  /** The points the map must show (`mapShapes(...).frame`): one is centred, several are fitted. */
  frame: GeoPoint[];
  /** False (the default) for a picture of a place: no dragging or zooming. */
  interactive?: boolean;
  isDarkMode: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A street-level view of one place. */
export const PLACE_ZOOM = 15;
