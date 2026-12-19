import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useLazyGeoReverseQuery, useLazyGeoSearchQuery } from '../store/api/customerApi';
import { COLORS, RADIUS } from '../constants/theme';

// react-native-webview has no web version: on the web the picker uses the GPS button only
const WebView = Platform.OS === 'web' ? null : require('react-native-webview').WebView;

// Dhaka, when we know nothing better
const DHAKA = { lat: 23.8103, lng: 90.4125 };

/**
 * Leaflet map inside a WebView, OpenStreetMap tiles (free, no key) — the same approach as the go-track app.
 * The map only shows and moves the pin; search and address lookup go through our backend,
 * which switches to Google when GOOGLE_MAPS_API_KEY is set on the server.
 */
const mapHtml = (lat, lng) => `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{height:100%;margin:0;padding:0}.leaflet-control-attribution{font-size:9px}</style>
</head><body><div id="map"></div><script>
  var map = L.map('map', { zoomControl: false }).setView([${lat}, ${lng}], 16);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  var pin = L.marker([${lat}, ${lng}], { draggable: true }).addTo(map);
  function send(p) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'PIN', lat: p.lat, lng: p.lng }));
  }
  pin.on('dragend', function () { send(pin.getLatLng()); });
  map.on('click', function (e) { pin.setLatLng(e.latlng); send(e.latlng); });
  window.movePin = function (lat, lng) { pin.setLatLng([lat, lng]); map.setView([lat, lng], 17); };
  setTimeout(function () { map.invalidateSize(); }, 300);
</script></body></html>`;

/** current GPS position (falls back to the last known one) or null */
export async function currentPosition() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return { error: 'Allow location to find you on the map.' };
  let loc = null;
  try {
    loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  } catch {
    loc = await Location.getLastKnownPositionAsync().catch(() => null);
  }
  if (!loc) return { error: 'Could not read your location. Turn on GPS and try again.' };
  return { lat: loc.coords.latitude, lng: loc.coords.longitude };
}

/**
 * Full-screen map to choose the delivery location.
 * onPick({ lat, lng, address }) — address is the looked-up text (may be empty).
 */
export function DeliveryLocationPicker({ visible, initial, onClose, onPick }) {
  const web = useRef(null);
  const [point, setPoint] = useState(initial || null);
  const [start, setStart] = useState(initial || null);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [reverse] = useLazyGeoReverseQuery();
  const [search, { isFetching: searching }] = useLazyGeoSearchQuery();

  const lookup = useCallback(
    async (p) => {
      try {
        const r = await reverse(p).unwrap();
        setAddress(r?.address || '');
      } catch {
        setAddress('');
      }
    },
    [reverse]
  );

  const movePin = (p) => {
    setPoint(p);
    web.current?.injectJavaScript(`window.movePin && window.movePin(${p.lat}, ${p.lng}); true;`);
    lookup(p);
  };

  const gps = async () => {
    setError('');
    setBusy(true);
    const r = await currentPosition();
    setBusy(false);
    if (r.error) return setError(r.error);
    if (!start) setStart(r);
    movePin(r);
  };

  // open at the saved location, else at the phone's location
  useEffect(() => {
    if (!visible) return;
    setError('');
    setResults([]);
    setQ('');
    if (initial) {
      setStart(initial);
      setPoint(initial);
      lookup(initial);
    } else {
      setStart(null);
      setPoint(null);
      gps();
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const runSearch = async () => {
    if (q.trim().length < 3) return;
    setError('');
    try {
      const r = await search(q.trim()).unwrap();
      setResults(r || []);
      if (!r?.length) setError('Nothing found. Try another area name, or move the pin.');
    } catch (e) {
      setError(e?.message || 'Search failed.');
    }
  };

  const center = start || point || DHAKA;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close map">
            <Ionicons name="close" size={24} color={COLORS.dark} />
          </Pressable>
          <Text style={styles.title}>Delivery location · ডেলিভারির ঠিকানা</Text>
        </View>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={16} color={COLORS.slate400} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={runSearch}
            placeholder="Search area, road, landmark"
            placeholderTextColor={COLORS.slate400}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {searching ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
        </View>
        {results.length ? (
          <View style={styles.results}>
            {results.map((r, i) => (
              <Pressable
                key={`${r.lat},${r.lng},${i}`}
                style={styles.result}
                onPress={() => {
                  setResults([]);
                  if (!start) setStart({ lat: r.lat, lng: r.lng });
                  movePin({ lat: r.lat, lng: r.lng });
                  setAddress(r.name);
                }}
              >
                <Ionicons name="location-outline" size={16} color={COLORS.primary} />
                <Text style={styles.resultText} numberOfLines={2}>{r.name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.mapBox}>
          {WebView && (start || point) ? (
            <WebView
              ref={web}
              originWhitelist={['*']}
              source={{ html: mapHtml(center.lat, center.lng) }}
              onMessage={(e) => {
                try {
                  const m = JSON.parse(e.nativeEvent.data);
                  if (m.type === 'PIN') {
                    const p = { lat: m.lat, lng: m.lng };
                    setPoint(p);
                    lookup(p);
                  }
                } catch {
                  // ignore
                }
              }}
              javaScriptEnabled
              style={{ flex: 1 }}
            />
          ) : (
            <View style={styles.mapWait}>
              {busy ? <ActivityIndicator color={COLORS.primary} /> : null}
              <Text style={styles.waitText}>
                {busy ? 'Finding you…' : WebView ? 'Tap “My location” or search to show the map.' : 'Use “My location” to set where to deliver.'}
              </Text>
            </View>
          )}
          <Pressable onPress={gps} style={styles.gpsBtn} accessibilityRole="button" accessibilityLabel="Use my current location">
            {busy ? <ActivityIndicator size="small" color={COLORS.primary} /> : <Ionicons name="locate" size={20} color={COLORS.primary} />}
            <Text style={styles.gpsText}>My location</Text>
          </Pressable>
        </View>

        <View style={styles.bottom}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.hint}>Tap the map or drag the pin to your door. · পিন আপনার বাসার উপর রাখুন</Text>
          {address ? (
            <Text style={styles.address} numberOfLines={2}>
              {address}
            </Text>
          ) : null}
          <Pressable
            disabled={!point}
            onPress={() => onPick({ ...point, address })}
            style={[styles.confirm, !point && { opacity: 0.5 }]}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.confirmText}>Use this location</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 16, fontWeight: '900', color: COLORS.dark },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.dark },
  results: { marginHorizontal: 16, marginTop: 6, backgroundColor: '#fff', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.slate200 },
  result: { flexDirection: 'row', gap: 8, padding: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.slate200 },
  resultText: { flex: 1, fontSize: 12.5, color: COLORS.slate700 },
  mapBox: { flex: 1, margin: 16, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: COLORS.slate100 },
  mapWait: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  waitText: { fontSize: 13, color: COLORS.slate500, textAlign: 'center' },
  gpsBtn: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  gpsText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  bottom: { paddingHorizontal: 16, paddingBottom: 8, gap: 6 },
  hint: { fontSize: 12, color: COLORS.slate500 },
  address: { fontSize: 13, fontWeight: '700', color: COLORS.dark },
  error: { fontSize: 12.5, color: '#9f1239', fontWeight: '600' },
  confirm: { height: 50, borderRadius: RADIUS.md, backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  confirmText: { color: '#fff', fontSize: 15, fontWeight: '900' },
});
