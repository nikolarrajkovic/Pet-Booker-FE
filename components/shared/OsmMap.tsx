import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import {
  buildOsmMapPage,
  osmMapCommandScript,
  parseOsmMapEvent,
  type MapPoint,
  type OsmCircle,
  type OsmLine,
  type OsmMapCommand,
  type OsmMarker,
} from '../../services/osm-map-page';
import { getApiBaseUrl } from '../../services/http';
import { BRAND_GREEN, themeColors } from '../../hooks/useThemeColors';
import { useLocale } from '../../context/LocaleContext';

export type { OsmMarker, OsmLine, OsmCircle, MapPoint };

export type OsmMapHandle = {
  /** Frame these points (one point: centre on it). */
  fitTo(points: MapPoint[], padding?: number): void;
  setCenter(point: MapPoint, zoom?: number, animate?: boolean): void;
};

export type OsmMapProps = {
  /** Where the map opens. Read once: move it later with the handle. */
  initialCenter: MapPoint;
  /** Leaflet zoom: 12 a city, 15 a neighbourhood, 17 a street. */
  initialZoom: number;
  markers?: OsmMarker[];
  lines?: OsmLine[];
  /** Approximate areas, drawn as shaded circles. */
  circles?: OsmCircle[];
  isDarkMode?: boolean;
  /**
   * False for a map that only shows a place: it can't be dragged or zoomed, and touches go to
   * whatever is under it (the page's scroll, a press on the card). Read once. Default true.
   */
  interactive?: boolean;
  onMarkerPress?: (id: string) => void;
  onMapPress?: () => void;
  /** After a pan or zoom settles, with the new centre. */
  onMoveEnd?: (center: MapPoint, zoom: number) => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * The page's own address. OpenStreetMap's tile policy asks every request to say where it comes
 * from, and a WebView page loaded from a string has no origin of its own, so it borrows ours: the
 * web app's public origin when the build knows it, else the API's.
 */
function pageBaseUrl(): string | undefined {
  const web = process.env.EXPO_PUBLIC_WEB_BASE_URL?.trim().replace(/\/+$/, '');
  if (web) return `${web}/`;
  try {
    return `${getApiBaseUrl()}/`;
  } catch {
    return undefined;
  }
}

/**
 * A map on a phone: OpenStreetMap tiles drawn by Leaflet in a WebView (`services/osm-map-page.ts`).
 * Free and keyless; there is no Google in it. The parked Google versions of the three phone maps
 * are the `*.google.tsx` files beside them, which nothing imports.
 *
 * Markers and lines are props, diffed inside the page, so a re-render moves what changed and
 * leaves the camera alone; camera moves go through the ref. Native only: the web maps are
 * `services/web-map.ts` on Leaflet directly.
 */
const OsmMap = forwardRef<OsmMapHandle, OsmMapProps>(function OsmMap(
  {
    initialCenter,
    initialZoom,
    markers,
    lines,
    circles,
    isDarkMode = false,
    interactive = true,
    onMarkerPress,
    onMapPress,
    onMoveEnd,
    style,
  },
  ref
) {
  const { t } = useLocale();
  const { hex } = themeColors(isDarkMode);
  const webRef = useRef<WebView>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const ready = status === 'ready';
  // Camera moves asked for before the page is up, run once it is.
  const pending = useRef<OsmMapCommand[]>([]);
  // The page is built once; a new HTML string would reload the map from scratch.
  const [page] = useState(() => ({
    html: buildOsmMapPage({ center: initialCenter, zoom: initialZoom, isDarkMode, interactive }),
    baseUrl: pageBaseUrl(),
  }));
  // The latest callbacks, so the message handler never runs a stale closure.
  const handlers = useRef({ onMarkerPress, onMapPress, onMoveEnd });
  handlers.current = { onMarkerPress, onMapPress, onMoveEnd };

  const send = (command: OsmMapCommand) => {
    webRef.current?.injectJavaScript(osmMapCommandScript(command));
  };
  const sendOrQueue = (command: OsmMapCommand) => {
    if (ready) send(command);
    else pending.current.push(command);
  };

  useImperativeHandle(ref, () => ({
    fitTo: (points, padding = 50) => sendOrQueue({ type: 'fitTo', points, padding }),
    setCenter: (point, zoom, animate = true) =>
      sendOrQueue({ type: 'setCenter', point, zoom, animate }),
  }));

  // Markers and lines follow the props; the page diffs them by id.
  useEffect(() => {
    if (ready) send({ type: 'setMarkers', markers: markers ?? [] });
  }, [ready, markers]);
  useEffect(() => {
    if (ready) send({ type: 'setLines', lines: lines ?? [] });
  }, [ready, lines]);
  useEffect(() => {
    if (ready) send({ type: 'setCircles', circles: circles ?? [] });
  }, [ready, circles]);
  useEffect(() => {
    if (ready) send({ type: 'setDark', dark: isDarkMode });
  }, [ready, isDarkMode]);
  useEffect(() => {
    if (!ready) return;
    pending.current.splice(0).forEach(send);
  }, [ready]);

  const onMessage = (e: WebViewMessageEvent) => {
    const event = parseOsmMapEvent(e.nativeEvent.data);
    if (!event) return;
    switch (event.type) {
      case 'ready':
        setStatus('ready');
        break;
      case 'error':
        setStatus('failed');
        break;
      case 'markerPress':
        handlers.current.onMarkerPress?.(event.id);
        break;
      case 'mapPress':
        handlers.current.onMapPress?.();
        break;
      case 'moveEnd':
        handlers.current.onMoveEnd?.(
          { latitude: event.latitude, longitude: event.longitude },
          event.zoom
        );
        break;
    }
  };

  // The page itself loads; anything it would navigate to (the OpenStreetMap credit link) opens
  // in the browser instead of replacing the map.
  const onShouldStartLoadWithRequest = (request: ShouldStartLoadRequest) => {
    const { url } = request;
    if (url.startsWith('about:') || url.startsWith('data:')) return true;
    if (page.baseUrl && url === page.baseUrl) return true;
    if (/^https?:\/\//.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  };

  return (
    <View style={[{ flex: 1, backgroundColor: hex.bg }, style]}>
      <WebView
        ref={webRef}
        // A still map lets every touch through, so a page scrolls over it and a card can take the
        // press; the page itself also refuses drags and zooms.
        pointerEvents={interactive ? 'auto' : 'none'}
        source={{ html: page.html, baseUrl: page.baseUrl }}
        originWhitelist={['*']}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onError={() => setStatus('failed')}
        javaScriptEnabled
        domStorageEnabled
        applicationNameForUserAgent="PetBooker"
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: 'transparent' }}
      />
      {status !== 'ready' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {status === 'loading' ? <ActivityIndicator color={BRAND_GREEN} /> : null}
          <Text style={{ color: hex.subtext, marginTop: 8, fontSize: 13 }}>
            {status === 'loading' ? t('shared.loadingMap') : t('shared.mapLoadFailed')}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

export default OsmMap;
