import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { COLORS } from '../constants/theme';

const useNative = Platform.OS !== 'web';

/**
 * Branded opening screen shown once each time the app starts.
 * Logo pops in inside pulsing rings, curvy waves rise from the bottom,
 * then the whole screen fades away (when `ready` and the intro has played).
 */
export function AnimatedSplash({ ready, onFinish }) {
  const { width, height } = useWindowDimensions();
  const logo = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const waves = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const introDone = useRef(false);
  const finished = useRef(false);
  const readyRef = useRef(ready);
  readyRef.current = ready;

  const finish = () => {
    if (finished.current || !introDone.current || !readyRef.current) return;
    finished.current = true;
    Animated.timing(fade, { toValue: 0, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: useNative }).start(() => onFinish?.());
  };

  useEffect(() => {
    Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: useNative })).start();
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logo, { toValue: 1, friction: 6, tension: 60, useNativeDriver: useNative }),
        Animated.timing(waves, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: useNative }),
      ]),
      Animated.timing(text, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: useNative }),
      Animated.delay(650),
    ]).start(() => {
      introDone.current = true;
      finish();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const logoSize = Math.min(width * 0.42, 170);
  const ringStyle = (delay) => ({
    opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45 - delay * 0.15, 0] }),
    transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7 + delay * 0.35] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]} pointerEvents="none">
      <LinearGradient
        colors={[COLORS.primaryInk, COLORS.primaryDeep, COLORS.primary]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.glow, { width: width * 1.2, height: width * 1.2, top: -width * 0.55, left: -width * 0.1 }]} />

      {/* rising curvy waves */}
      <Animated.View
        style={[
          styles.waves,
          {
            height: height * 0.36,
            transform: [{ translateY: waves.interpolate({ inputRange: [0, 1], outputRange: [height * 0.36, 0] }) }],
          },
        ]}
      >
        <Svg viewBox="0 0 360 200" preserveAspectRatio="none" width="100%" height="100%">
          <Path d="M0 70 C 80 10, 160 120, 240 60 C 300 18, 330 30, 360 50 L360 200 L0 200 Z" fill={COLORS.cream} opacity={0.12} />
          <Path d="M0 110 C 90 50, 170 150, 260 95 C 310 66, 340 74, 360 88 L360 200 L0 200 Z" fill={COLORS.cream} opacity={0.22} />
          <Path d="M0 150 C 100 100, 200 190, 290 140 C 325 122, 345 124, 360 132 L360 200 L0 200 Z" fill={COLORS.paper} />
        </Svg>
      </Animated.View>

      <View style={styles.center}>
        <View style={{ width: logoSize, height: logoSize, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[styles.ring, { width: logoSize, height: logoSize }, ringStyle(0)]} />
          <Animated.View style={[styles.ring, { width: logoSize, height: logoSize }, ringStyle(1)]} />
          <Animated.View
            style={[
              styles.logoWrap,
              {
                width: logoSize,
                height: logoSize,
                opacity: logo,
                transform: [
                  { scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                  { rotate: logo.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
                ],
              },
            ]}
          >
            <Image source={require('../../assets/logo.png')} style={{ width: logoSize - 14, height: logoSize - 14 }} resizeMode="contain" />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            alignItems: 'center',
            marginTop: 34,
            opacity: text,
            transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
          }}
        >
          <Text style={styles.title}>Netro Hospital</Text>
          <Text style={styles.bangla}>নেত্র আধুনিক চক্ষু হাসপাতাল</Text>
          <View style={styles.pill}>
            <View style={styles.dot} />
            <Text style={styles.pillText}>Shareholder Portal</Text>
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 100, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: COLORS.cream, opacity: 0.08 },
  waves: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 2, borderColor: COLORS.cream },
  logoWrap: {
    borderRadius: 999,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 26,
    elevation: 14,
  },
  title: { color: COLORS.white, fontSize: 28, fontWeight: '800', letterSpacing: 0.3 },
  bangla: { color: COLORS.cream, fontSize: 15, marginTop: 4, opacity: 0.9 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,253,208,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,253,208,0.3)',
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.accent },
  pillText: { color: COLORS.cream, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
});
