import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GeoPoint } from '../../../services/geocoding';
import { haversineKm } from '../../../services/distance';
import { fetchRoutePath } from '../../../services/route-path';
import { BRAND_GREEN, themeColors } from '../../../hooks/useThemeColors';
import { useLocale } from '../../../context/LocaleContext';
import { DEFAULT_LOCATION } from '../../../hooks/useLocation';
import OsmMap, {
  type OsmLine,
  type OsmMapHandle,
  type OsmMarker,
} from '../../../components/shared/OsmMap';

export type LiveDirectionsMapProps = {
  /**
   * The moving end of the route: the partner's own GPS in partner mode, the
   * provider's streamed position in booker mode.
   */
  origin: GeoPoint | null;
  /**
   * The location lookup finished without a position (permission denied, timed
   * out, unavailable). Distinguishes a real failure from "still resolving" so
   * the overlay can offer Retry instead of spinning forever.
   */
  originFailed?: boolean;
  onRetryLocate?: () => void;
  /** The selected pickup/drop-off location — the destination pin + route end. */
  destination: GeoPoint | null;
  destinationLabel: string;
  /**
   * Path already travelled, chronological — drawn faded behind the route. Used
   * booker-side to show where the provider has been (from the tracking trail).
   */
  trail?: GeoPoint[];
  /** Title of the moving marker. Defaults to "You are here" (partner mode). */
  originLabel?: string;
  /** Overlay text while the origin resolves. Defaults to "Locating you…". */
  waitingLabel?: string;
  /** Reports the resolved route's distance/ETA so the parent can label it. */
  onRouteSummary?: (summary: { km: number; mins: number | null } | null) => void;
  isDarkMode: boolean;
};

const EDGE = 50;
/** The moving end: the partner's own position, or the tracked provider's. */
const ORIGIN_COLOR = '#2563EB';
const TRAIL_COLOR = 'rgba(37,99,235,0.35)';
// Re-fetch the driving route only after the partner has moved this far since the
// last route request — the GPS stream ticks every few seconds, and re-routing on
// every tick would hammer the OSRM demo server for no visible gain.
const REROUTE_THRESHOLD_KM = 0.08;

/** Floating status pill centred over the map (locating / route / error). */
const chipStyle = (bg: string) =>
  ({
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: bg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 3,
  }) as const;

/**
 * Inline live-session directions map, shared by both sides of a booking: it draws
 * the driving road from a moving origin to a fixed destination, with a marker at
 * each end. Partner mode routes their own GPS to the selected pickup/drop-off;
 * booker mode routes the provider's streamed position to the booker's location
 * (plus the trail the provider has already covered). The route re-draws when the
 * destination changes and refreshes as the origin moves. On OpenStreetMap (OsmMap).
 * (Parked Google version: LiveDirectionsMap.google.tsx. Web build: LiveDirectionsMap.web.tsx.)
 */
export default function LiveDirectionsMap({
  origin,
  originFailed,
  onRetryLocate,
  destination,
  destinationLabel,
  trail,
  originLabel,
  waitingLabel,
  onRouteSummary,
  isDarkMode,
}: LiveDirectionsMapProps) {
  const { t } = useLocale();
  const { hex } = themeColors(isDarkMode);
  const mapRef = useRef<OsmMapHandle>(null);
  const [route, setRoute] = useState<GeoPoint[] | null>(null);
  // The origin/destination the current route was computed for — used to throttle
  // re-fetches to real destination changes + meaningful origin movement.
  const routedFrom = useRef<GeoPoint | null>(null);
  const routedTo = useRef<GeoPoint | null>(null);

  useEffect(() => {
    if (!destination) {
      setRoute(null);
      routedFrom.current = null;
      routedTo.current = null;
      onRouteSummary?.(null);
      return;
    }
    if (!origin) return;
    const destChanged =
      !routedTo.current ||
      routedTo.current.latitude !== destination.latitude ||
      routedTo.current.longitude !== destination.longitude;
    const movedFar =
      !routedFrom.current || haversineKm(routedFrom.current, origin) > REROUTE_THRESHOLD_KM;
    if (!destChanged && !movedFar) return;

    let active = true;
    (async () => {
      const path = await fetchRoutePath(origin, destination);
      if (!active) return;
      routedFrom.current = origin;
      routedTo.current = destination;
      setRoute(path.coords);
      onRouteSummary?.({ km: path.km, mins: path.mins });
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, destination]);

  // Frame the whole route (or both endpoints) when the destination or route
  // changes — but not on every origin tick, so the camera doesn't jitter while
  // the partner drives.
  useEffect(() => {
    if (!destination) return;
    const pts =
      route && route.length > 1 ? route : ([origin, destination].filter(Boolean) as GeoPoint[]);
    if (pts.length >= 2) {
      mapRef.current?.fitTo(pts, EDGE);
    } else if (pts.length === 1) {
      mapRef.current?.setCenter(pts[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, destination]);

  // With no destination there's nothing to frame, so the camera simply follows
  // the moving origin (booker watching a provider whose destination we couldn't
  // resolve). Gated on `destination` so it never fights the fit above.
  useEffect(() => {
    if (destination || !origin) return;
    mapRef.current?.setCenter(origin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination, origin?.latitude, origin?.longitude]);

  // Where the map opens; the effects above frame the real route as soon as there is one.
  const [initialCenter] = useState<GeoPoint>(() => destination ?? origin ?? DEFAULT_LOCATION);

  const lines = useMemo<OsmLine[]>(() => {
    const out: OsmLine[] = [];
    if (trail && trail.length > 1) {
      out.push({ id: 'trail', coordinates: trail, color: TRAIL_COLOR, width: 3 });
    }
    if (route && route.length > 1) {
      out.push({ id: 'route', coordinates: route, color: BRAND_GREEN, width: 4 });
    }
    return out;
  }, [trail, route]);

  const markers = useMemo<OsmMarker[]>(() => {
    const out: OsmMarker[] = [];
    if (destination) {
      out.push({
        id: 'destination',
        kind: 'pin',
        color: BRAND_GREEN,
        ...destination,
        title: destinationLabel || t('shared.destination'),
      });
    }
    if (origin) {
      out.push({
        id: 'origin',
        kind: 'dot',
        color: ORIGIN_COLOR,
        ...origin,
        title: originLabel || t('shared.youAreHere'),
      });
    }
    return out;
  }, [destination, origin, destinationLabel, originLabel, t]);

  return (
    <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden' }}>
      <OsmMap
        ref={mapRef}
        initialCenter={initialCenter}
        initialZoom={13}
        markers={markers}
        lines={lines}
        isDarkMode={isDarkMode}
      />
      {!origin ? (
        <View style={chipStyle(hex.card)}>
          {originFailed ? (
            <>
              <Ionicons name="location-outline" size={14} color="#F97316" />
              <Text style={{ color: hex.text, marginLeft: 6, fontSize: 12 }}>
                {t('liveSession.locationUnavailable')}
              </Text>
              {onRetryLocate ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={onRetryLocate}
                  style={{ marginLeft: 10 }}>
                  <Text style={{ color: '#00A85A', fontSize: 12, fontWeight: '700' }}>
                    {t('common.retry')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : (
            <>
              <ActivityIndicator size="small" color={BRAND_GREEN} />
              <Text style={{ color: hex.text, marginLeft: 8, fontSize: 12 }}>
                {waitingLabel || t('liveSession.locatingYou')}
              </Text>
            </>
          )}
        </View>
      ) : destination && !route ? (
        <View style={chipStyle(hex.card)}>
          <Ionicons name="navigate-outline" size={14} color={BRAND_GREEN} />
          <Text style={{ color: hex.text, marginLeft: 6, fontSize: 12 }}>
            {t('liveSession.findingRoute')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
