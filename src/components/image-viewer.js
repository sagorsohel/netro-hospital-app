import React, { useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fileUrl, isPdf } from '../lib/config';
import { COLORS } from '../constants/theme';

/** Full-screen dark viewer for one picture. Tap the X (or the back button) to close. */
export function ImageViewer({ uri, title, onClose }) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  return (
    <Modal visible={Boolean(uri)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close} accessibilityLabel="Close picture">
            <Ionicons name="close" size={22} color={COLORS.white} />
          </Pressable>
        </View>
        {uri ? (
          <Image
            source={{ uri }}
            style={styles.full}
            resizeMode="contain"
            onLoadEnd={() => setLoading(false)}
            accessibilityLabel={title}
          />
        ) : null}
        {loading ? <ActivityIndicator style={StyleSheet.absoluteFill} color={COLORS.white} size="large" /> : null}
      </View>
    </Modal>
  );
}

/**
 * A rounded thumbnail of an uploaded file (photo, NID side...).
 * Shows a placeholder when nothing was uploaded, a PDF tile for PDFs,
 * and calls onOpen(url, label) when tapped.
 */
export function DocThumb({ url, label, onOpen, height = 120 }) {
  const full = fileUrl(url);
  const [failed, setFailed] = useState(false);

  if (!full) {
    return (
      <View style={[styles.thumb, styles.thumbEmpty, { height }]}>
        <Ionicons name="image-outline" size={24} color={COLORS.slate300} />
        <Text style={styles.emptyText}>Not uploaded</Text>
        <Text style={styles.thumbLabel}>{label}</Text>
      </View>
    );
  }

  if (isPdf(full)) {
    return (
      <Pressable onPress={() => Linking.openURL(full)} style={[styles.thumb, styles.thumbEmpty, { height }]} accessibilityLabel={`Open ${label} PDF`}>
        <Ionicons name="document-text-outline" size={28} color={COLORS.accent} />
        <Text style={styles.emptyText}>PDF · tap to open</Text>
        <Text style={styles.thumbLabel}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => onOpen?.(full, label)}
      style={({ pressed }) => [styles.thumb, { height }, pressed && { opacity: 0.85 }]}
      accessibilityLabel={`View ${label}`}
    >
      {failed ? (
        <View style={[StyleSheet.absoluteFill, styles.thumbEmpty]}>
          <Ionicons name="cloud-offline-outline" size={22} color={COLORS.slate400} />
          <Text style={styles.emptyText}>Could not load</Text>
        </View>
      ) : (
        <Image source={{ uri: full }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailed(true)} />
      )}
      <View style={styles.thumbBar}>
        <Text style={styles.thumbBarText}>{label}</Text>
        <Ionicons name="expand-outline" size={13} color={COLORS.white} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,15,10,0.96)' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 10, gap: 12 },
  title: { flex: 1, color: COLORS.white, fontSize: 16, fontWeight: '700' },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  full: { flex: 1, width: '100%' },
  thumb: { flex: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: COLORS.slate100, borderWidth: 1, borderColor: COLORS.slate200 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.slate50, borderStyle: 'dashed' },
  emptyText: { fontSize: 11.5, color: COLORS.slate400, fontWeight: '600' },
  thumbLabel: { fontSize: 12, color: COLORS.slate600, fontWeight: '700' },
  thumbBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,61,28,0.72)',
  },
  thumbBarText: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
});
