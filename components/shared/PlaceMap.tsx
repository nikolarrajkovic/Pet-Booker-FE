import React, { useEffect, useMemo, useRef } from 'react';
import OsmMap, { type OsmCircle, type OsmMapHandle, type OsmMarker } from './OsmMap';
import { PLACE_ZOOM, type PlaceMapProps } from './placeMapTypes';

export type { PlaceMapPin, PlaceMapArea, PlaceMapProps } from './placeMapTypes';
export { PLACE_ZOOM } from './placeMapTypes';

/**
 * Pins and areas on an OpenStreetMap map (phone: `OsmMap`; web: `PlaceMap.web.tsx`). The location
 * cards draw it still and small, and their larger view draws it interactive.
 */
export default function PlaceMap({
  pins,
  areas = [],
  frame,
  interactive = false,
  isDarkMode,
  style,
}: PlaceMapProps) {
  const ref = useRef<OsmMapHandle>(null);
  const markers = useMemo<OsmMarker[]>(
    () =>
      pins.map((p) => ({
        id: p.id,
        kind: 'pin',
        color: p.color,
        latitude: p.point.latitude,
        longitude: p.point.longitude,
        title: p.title,
      })),
    [pins]
  );
  const circles = useMemo<OsmCircle[]>(
    () =>
      areas.map((a) => ({
        id: a.id,
        center: a.center,
        radiusMeters: a.radiusMeters,
        color: a.color,
      })),
    [areas]
  );
  const frameKey = JSON.stringify(frame);
  useEffect(() => {
    if (frame.length === 1) ref.current?.setCenter(frame[0], PLACE_ZOOM, false);
    else if (frame.length > 1) ref.current?.fitTo(frame, 32);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey]);

  const first = frame[0];
  if (!first) return null;
  return (
    <OsmMap
      ref={ref}
      initialCenter={first}
      initialZoom={PLACE_ZOOM}
      markers={markers}
      circles={circles}
      isDarkMode={isDarkMode}
      interactive={interactive}
      style={style}
    />
  );
}
