import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOW } from '../constants/theme';

const ICONS = {
  index: { on: 'grid', off: 'grid-outline', label: 'Dashboard' },
  details: { on: 'stats-chart', off: 'stats-chart-outline', label: 'Details' },
  profile: { on: 'person-circle', off: 'person-circle-outline', label: 'Profile' },
};

/** Floating, rounded bottom bar with a sliding green pill under the active tab */
export function CurvyTabBar({ state, descriptors, emitter, navigateToTab, insets }) {
  const [width, setWidth] = useState(0);
  // tabs this person may not open are left out (options.hidden)
  const visible = state.routes.filter((r) => !descriptors[r.key]?.options?.hidden);
  const activeIndex = Math.max(0, visible.findIndex((r) => r.key === state.routes[state.index]?.key));
  const slide = useRef(new Animated.Value(activeIndex)).current;
  const count = visible.length || 1;
  const pad = 6;
  const slot = width ? (width - pad * 2) / count : 0;

  useEffect(() => {
    Animated.spring(slide, { toValue: activeIndex, friction: 8, tension: 70, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [activeIndex, slide]);

  // full-screen POS hides the bar
  if (descriptors[state.routes[state.index]?.key]?.options?.hideTabBar) return null;

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets?.bottom || 0, 12) }]} pointerEvents="box-none">
      <View style={[styles.bar, SHADOW.float]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {slot > 0 && (
          <Animated.View
            style={[
              styles.pill,
              {
                width: slot,
                left: pad,
                transform: [{ translateX: slide.interpolate({ inputRange: [0, Math.max(1, count - 1)], outputRange: [0, slot * Math.max(1, count - 1)] }) }],
              },
            ]}
          />
        )}
        {visible.map((route) => {
          const focused = route.key === state.routes[state.index]?.key;
          const meta = descriptors[route.key]?.options?.tabMeta || ICONS[route.name] || { on: 'ellipse', off: 'ellipse-outline', label: descriptors[route.key]?.options?.title || route.name };
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={meta.label}
              style={styles.item}
            >
              <View>
                <Ionicons name={focused ? meta.on : meta.off} size={21} color={focused ? COLORS.white : COLORS.slate500} />
                {meta.badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{meta.badge > 99 ? '99+' : meta.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, focused && styles.labelOn]}>{meta.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22 },
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 30,
    padding: 6,
    borderWidth: 1,
    borderColor: 'rgba(0,138,61,0.08)',
  },
  pill: { position: 'absolute', top: 6, bottom: 6, borderRadius: 24, backgroundColor: COLORS.primary },
  item: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 24 },
  label: { fontSize: 11.5, fontWeight: '800', color: COLORS.slate500 },
  labelOn: { color: COLORS.white },
  badge: { position: 'absolute', top: -6, right: -11, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.white },
  badgeText: { color: COLORS.white, fontSize: 9.5, fontWeight: '900' },
});
