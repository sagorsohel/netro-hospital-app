import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from '../constants/theme';

/**
 * A green gradient block whose bottom edge is a soft wave.
 * Used behind the login logo and on top of every panel screen.
 */
export function CurvedHeader({ height = 260, children, style, waveColor = COLORS.paper, variant = 'wave' }) {
  return (
    <View style={[{ height }, style]}>
      <LinearGradient
        colors={[COLORS.primaryInk, COLORS.primaryDeep, COLORS.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* soft glowing blobs for depth */}
      <View style={[styles.blob, { width: height * 1.1, height: height * 1.1, top: -height * 0.55, right: -height * 0.35, opacity: 0.13 }]} />
      <View style={[styles.blob, { width: height * 0.7, height: height * 0.7, top: height * 0.25, left: -height * 0.35, opacity: 0.08 }]} />
      <View style={[styles.blobRed, { width: 70, height: 70, top: height * 0.18, right: 36 }]} />
      {children}
      <Wave color={waveColor} variant={variant} style={styles.wave} />
    </View>
  );
}

/** The wave itself: drawn at the bottom of a header */
export function Wave({ color = COLORS.paper, variant = 'wave', style }) {
  // two layers: a translucent echo wave, then the solid one
  const solid =
    variant === 'arc'
      ? 'M0 70 C 90 18, 270 18, 360 70 L360 90 L0 90 Z'
      : 'M0 48 C 70 86, 140 10, 220 40 C 280 62, 320 70, 360 36 L360 90 L0 90 Z';
  const echo =
    variant === 'arc'
      ? 'M0 54 C 100 6, 260 6, 360 54 L360 90 L0 90 Z'
      : 'M0 30 C 80 74, 150 0, 230 26 C 290 46, 330 50, 360 20 L360 90 L0 90 Z';
  return (
    <Svg viewBox="0 0 360 90" preserveAspectRatio="none" style={[{ width: '100%', height: 70 }, style]}>
      <Path d={echo} fill={color} opacity={0.35} />
      <Path d={solid} fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wave: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: COLORS.cream },
  blobRed: { position: 'absolute', borderRadius: 999, backgroundColor: COLORS.accent, opacity: 0.12 },
});
