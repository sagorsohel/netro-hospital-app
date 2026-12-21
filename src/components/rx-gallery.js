import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';

/**
 * Prescription photos of an order (private: the links are signed and last ~15 minutes, the screen refetches them).
 * Swipe through them; tap one to open it full screen with pinch-zoom, rotate, next / previous.
 * PDFs open in the phone's PDF viewer.
 * previews: [{ kind: 'image'|'pdf', url }]
 */
export function RxGallery({ previews = [], height = 200 }) {
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(null); // index
  const [page, setPage] = useState(0);
  const list = previews.filter((p) => p?.url);
  if (!list.length) return null;
  const pageW = width - 36 - 32; // screen padding + card padding

  const openAt = (i) => {
    if (list[i].kind === 'pdf') Linking.openURL(list[i].url).catch(() => {});
    else setOpen(i);
  };

  return (
    <View>
      <FlatList
        data={list}
        keyExtractor={(_, i) => String(i)}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / pageW))}
        style={{ width: pageW }}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => openAt(index)} style={[styles.page, { width: pageW, height }]} accessibilityRole="imagebutton" accessibilityLabel={`প্রেসক্রিপশন ${index + 1}`}>
            {item.kind === 'pdf' ? (
              <View style={styles.pdf}>
                <Ionicons name="document-text" size={40} color={COLORS.secondary} />
                <Text style={styles.pdfText}>PDF · খুলতে চাপুন</Text>
              </View>
            ) : (
              <Thumb uri={item.url} />
            )}
            <View style={styles.badge}>
              <Ionicons name={item.kind === 'pdf' ? 'open-outline' : 'expand-outline'} size={12} color={COLORS.white} />
              <Text style={styles.badgeText}>
                {index + 1}/{list.length}
              </Text>
            </View>
          </Pressable>
        )}
      />
      {list.length > 1 ? (
        <View style={styles.dots}>
          {list.map((_, i) => (
            <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      <ZoomViewer images={list} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </View>
  );
}

function Thumb({ uri }) {
  const [state, setState] = useState('loading');
  return (
    <View style={StyleSheet.absoluteFill}>
      {state === 'error' ? (
        <View style={styles.pdf}>
          <Ionicons name="cloud-offline-outline" size={28} color={COLORS.slate400} />
          <Text style={styles.pdfText}>ছবি লোড হয়নি · নিচে টেনে রিফ্রেশ করুন</Text>
        </View>
      ) : (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoadEnd={() => setState((s) => (s === 'error' ? s : 'ok'))} onError={() => setState('error')} />
      )}
      {state === 'loading' ? <ActivityIndicator style={StyleSheet.absoluteFill} color={COLORS.primary} /> : null}
    </View>
  );
}

const zoomHtml = (uri, rotate) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=6, user-scalable=yes">
<style>html,body{margin:0;height:100%;background:#050f0a;display:flex;align-items:center;justify-content:center;overflow:auto}
img{max-width:${rotate % 180 ? '100vh' : '100vw'};max-height:${rotate % 180 ? '100vw' : '100vh'};transform:rotate(${rotate}deg);transition:transform .2s}</style>
</head><body><img src="${String(uri).replace(/"/g, '&quot;')}" alt="prescription"></body></html>`;

/** Full-screen photo: pinch to zoom (the WebView zooms natively on Android and iPhone), rotate, previous / next */
export function ZoomViewer({ images = [], index, onIndex, onClose }) {
  const insets = useSafeAreaInsets();
  const [rotate, setRotate] = useState(0);
  const item = index !== null && index !== undefined ? images[index] : null;
  const go = (d) => {
    let i = index;
    for (let k = 0; k < images.length; k++) {
      i = (i + d + images.length) % images.length;
      if (images[i]?.kind !== 'pdf') break;
    }
    setRotate(0);
    onIndex?.(i);
  };
  return (
    <Modal visible={Boolean(item)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Text style={styles.title}>
            প্রেসক্রিপশন {index !== null && index !== undefined ? index + 1 : ''}/{images.length}
          </Text>
          <Pressable onPress={() => setRotate((r) => (r + 90) % 360)} hitSlop={10} style={styles.round} accessibilityLabel="Rotate">
            <Ionicons name="refresh" size={20} color={COLORS.white} />
          </Pressable>
          <Pressable onPress={onClose} hitSlop={10} style={styles.round} accessibilityLabel="Close">
            <Ionicons name="close" size={22} color={COLORS.white} />
          </Pressable>
        </View>
        {item ? (
          <WebView
            key={`${index}-${rotate}`}
            source={{ html: zoomHtml(item.url, rotate) }}
            originWhitelist={['*']}
            style={{ flex: 1, backgroundColor: '#050f0a' }}
            scalesPageToFit
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            startInLoadingState
            renderLoading={() => <ActivityIndicator style={StyleSheet.absoluteFill} color={COLORS.white} size="large" />}
          />
        ) : null}
        {images.filter((i) => i.kind !== 'pdf').length > 1 ? (
          <View style={[styles.nav, { paddingBottom: insets.bottom + 14 }]}>
            <Pressable onPress={() => go(-1)} style={styles.navBtn} accessibilityLabel="Previous">
              <Ionicons name="chevron-back" size={24} color={COLORS.white} />
            </Pressable>
            <Text style={styles.navHint}>দুই আঙুলে বড় করুন</Text>
            <Pressable onPress={() => go(1)} style={styles.navBtn} accessibilityLabel="Next">
              <Ionicons name="chevron-forward" size={24} color={COLORS.white} />
            </Pressable>
          </View>
        ) : (
          <Text style={[styles.navHint, { textAlign: 'center', paddingBottom: insets.bottom + 14, paddingTop: 10 }]}>দুই আঙুলে বড় করুন</Text>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: 16, overflow: 'hidden', backgroundColor: COLORS.slate100 },
  pdf: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 },
  pdfText: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate600, textAlign: 'center' },
  badge: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,61,28,0.75)' },
  badgeText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.slate200 },
  dotOn: { width: 16, backgroundColor: COLORS.primary },
  backdrop: { flex: 1, backgroundColor: '#050f0a' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  title: { flex: 1, color: COLORS.white, fontSize: 15, fontWeight: '800' },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 10 },
  navBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  navHint: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600' },
});
