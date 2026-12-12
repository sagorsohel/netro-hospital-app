import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { ampm, MEAL_BN, MEAL_EN, MEDICINE_CHANNEL, getTaken, setTaken, doseLine } from '../lib/reminders';
import { COLORS, RADIUS } from '../constants/theme';

/**
 * Full-screen "medicine time" alarm, shown when a medicine alarm goes off while the app is open.
 * alarm = { date, time, meds: [{ id, medicineName, dose, meal, note }] }
 */
export function MedicineAlarm({ alarm, onClose }) {
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!alarm) return undefined;
    if (Platform.OS !== 'web') Vibration.vibrate([0, 900, 600], true);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      if (Platform.OS !== 'web') Vibration.cancel();
    };
  }, [alarm, pulse]);

  if (!alarm) return null;

  const taken = async () => {
    const keys = await getTaken(alarm.date);
    await setTaken(alarm.date, [...new Set([...keys, ...alarm.meds.map((m) => `${alarm.time}|${m.id}`)])]);
    onClose('taken');
  };
  const snooze = async () => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `💊 আবার মনে করাচ্ছি · ${ampm(alarm.time)}`,
          body: alarm.meds.map(doseLine).join('\n'),
          sound: 'default',
          data: { kind: 'medicine-snooze', date: alarm.date, time: alarm.time, ids: alarm.meds.map((m) => m.id), url: '/customer/reminders' },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 600, channelId: MEDICINE_CHANNEL },
      });
    } catch {
      // web / no permission: nothing to snooze
    }
    onClose('snoozed');
  };

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const ring = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });

  return (
    <Modal visible animationType="fade" onRequestClose={() => onClose('closed')} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 24 }]}>
        <View style={{ alignItems: 'center' }}>
          <View style={styles.bellWrap}>
            <Animated.View style={[styles.ring, { opacity: ring, transform: [{ scale: Animated.add(scale, 0.25) }] }]} />
            <Animated.View style={[styles.bell, { transform: [{ scale }] }]}>
              <Ionicons name="alarm" size={52} color={COLORS.white} />
            </Animated.View>
          </View>
          <Text style={styles.time}>{ampm(alarm.time)}</Text>
          <Text style={styles.title}>ওষুধ খাওয়ার সময় হয়েছে</Text>
          <Text style={styles.sub}>Time to take your medicine</Text>
        </View>

        <View style={styles.list}>
          {alarm.meds.map((m) => (
            <View key={m.id} style={styles.med}>
              <View style={styles.medIcon}>
                <Ionicons name="medical" size={20} color="#7C3AED" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.medName}>{m.medicineName}</Text>
                <Text style={styles.medDose}>
                  {[m.dose, m.meal ? `${MEAL_BN[m.meal]} (${MEAL_EN[m.meal]})` : null].filter(Boolean).join(' · ')}
                </Text>
                {m.note ? <Text style={styles.medNote}>{m.note}</Text> : null}
              </View>
            </View>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          <Pressable onPress={taken} style={({ pressed }) => [styles.btn, styles.btnMain, pressed && { opacity: 0.9 }]} accessibilityRole="button">
            <Ionicons name="checkmark-circle" size={22} color="#4C1D95" />
            <Text style={styles.btnMainText}>খেয়েছি · I took it</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={snooze} style={({ pressed }) => [styles.btn, styles.btnGhost, { flex: 1 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Ionicons name="time-outline" size={18} color={COLORS.white} />
              <Text style={styles.btnGhostText}>10 min later</Text>
            </Pressable>
            <Pressable onPress={() => onClose('closed')} style={({ pressed }) => [styles.btn, styles.btnGhost, { flex: 1 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Ionicons name="close" size={18} color={COLORS.white} />
              <Text style={styles.btnGhostText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#4C1D95', paddingHorizontal: 22, justifyContent: 'space-between' },
  bellWrap: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: '#C4B5FD' },
  bell: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#7C3AED', alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.35)' },
  time: { color: COLORS.white, fontSize: 44, fontWeight: '900', marginTop: 10, fontVariant: ['tabular-nums'] },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '800', marginTop: 4 },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 2 },
  list: { gap: 10, marginVertical: 18 },
  med: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  medIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center' },
  medName: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  medDose: { fontSize: 13.5, color: COLORS.slate600, marginTop: 2, fontWeight: '600' },
  medNote: { fontSize: 12.5, color: '#6D28D9', marginTop: 4 },
  btn: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnMain: { backgroundColor: '#DDD6FE' },
  btnMainText: { fontSize: 17, fontWeight: '900', color: '#4C1D95' },
  btnGhost: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  btnGhostText: { fontSize: 14.5, fontWeight: '800', color: COLORS.white },
});
