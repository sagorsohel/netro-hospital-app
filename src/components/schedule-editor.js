import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ampm, MEAL_BN } from '../lib/reminders';
import { COLORS } from '../constants/theme';

/**
 * When to take the medicine, written by staff while the bill is made. When the order is delivered it becomes a
 * reminder in the customer's app, which also counts how many pieces are left.
 */
export const SLOTS = [
  { time: '08:00', label: 'সকাল' },
  { time: '14:00', label: 'দুপুর' },
  { time: '21:00', label: 'রাত' },
];
const DAYS = [
  { days: null, label: 'নিয়মিত' },
  { days: 5, label: '5 দিন' },
  { days: 7, label: '7 দিন' },
  { days: 14, label: '14 দিন' },
  { days: 30, label: '30 দিন' },
];

/** "সকাল, রাত · 1 পিস করে · খাবারের পরে" */
export const scheduleText = (s) =>
  [
    s.times.map((t) => SLOTS.find((x) => x.time === t)?.label || ampm(t)).join(', '),
    s.qtyPerDose ? `${s.qtyPerDose} পিস করে` : '',
    MEAL_BN[s.meal] || '',
    s.regular ? 'নিয়মিত' : s.days ? `${s.days} দিন` : '',
  ]
    .filter(Boolean)
    .join(' · ');

export function ScheduleEditor({ value: s, onChange, disabled }) {
  // typed text is kept, so "0.5" can be written
  const [dose, setDose] = useState(s?.qtyPerDose ? String(s.qtyPerDose) : s ? '' : '1');
  if (!s) {
    return disabled ? null : (
      <Pressable
        onPress={() => {
          setDose('1');
          onChange({ times: ['08:00', '21:00'], qtyPerDose: 1, meal: 'after', regular: true, days: null });
        }}
        style={styles.add}
        hitSlop={6}
        accessibilityRole="button"
      >
        <Ionicons name="alarm-outline" size={16} color={PURPLE} />
        <Text style={styles.addText}>খাওয়ার সময় লিখুন (অ্যাপে অ্যালার্ম বাজবে)</Text>
      </Pressable>
    );
  }
  const set = (patch) => onChange({ ...s, ...patch });
  const toggle = (t) => set({ times: s.times.includes(t) ? s.times.filter((x) => x !== t) : [...s.times, t].sort() });
  const others = s.times.filter((t) => !SLOTS.some((x) => x.time === t));
  const dayOptions = s.days && !DAYS.some((d) => d.days === s.days) ? [...DAYS, { days: s.days, label: `${s.days} দিন` }] : DAYS;
  const chip = (key, on, label, onPress) => (
    <Pressable key={key} disabled={disabled} onPress={onPress} style={[styles.chip, on && styles.on]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[styles.chipText, on && { color: COLORS.white }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Ionicons name="alarm" size={16} color={PURPLE} />
        <Text style={styles.title}>খাওয়ার সময়</Text>
        {!disabled ? (
          <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="খাওয়ার সময় সরান">
            <Ionicons name="close" size={18} color={COLORS.slate500} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.wrap}>
        {SLOTS.map((x) => chip(x.time, s.times.includes(x.time), x.label, () => toggle(x.time)))}
        {others.map((t) => chip(t, true, `${ampm(t)} ×`, () => toggle(t)))}
      </View>
      <View style={styles.wrap}>{Object.entries(MEAL_BN).map(([k, label]) => chip(k, s.meal === k, label, () => set({ meal: s.meal === k ? null : k })))}</View>
      <View style={styles.wrap}>{dayOptions.map((d) => chip(d.label, (s.regular ? null : s.days) === d.days, d.label, () => set({ regular: d.days === null, days: d.days })))}</View>
      <View style={styles.row}>
        <Text style={styles.doseLabel}>প্রতিবার কত পিস (সিরাপ হলে খালি রাখুন)</Text>
        <TextInput
          value={dose}
          editable={!disabled}
          onChangeText={(t) => {
            const v = t.replace(/[^0-9.]/g, '').slice(0, 5);
            setDose(v);
            set({ qtyPerDose: Number(v) > 0 ? Number(v) : null });
          }}
          keyboardType="decimal-pad"
          style={styles.dose}
          accessibilityLabel="প্রতিবার কত পিস"
        />
      </View>
    </View>
  );
}

const PURPLE = '#6D28D9';
const styles = StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, minHeight: 32 },
  addText: { fontSize: 12.5, fontWeight: '800', color: PURPLE },
  box: { marginTop: 10, padding: 10, gap: 8, borderRadius: 14, backgroundColor: '#F5F3FF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 12.5, fontWeight: '800', color: PURPLE },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, height: 34, justifyContent: 'center', borderRadius: 17, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.white },
  on: { backgroundColor: PURPLE, borderColor: PURPLE },
  chipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700 },
  doseLabel: { flex: 1, fontSize: 12, color: COLORS.slate600 },
  dose: { width: 64, height: 38, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white, textAlign: 'center', fontSize: 14, fontWeight: '800', color: COLORS.dark },
});
