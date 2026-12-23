import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Field, PrimaryButton } from './pharmacy-ui';
import { useAddMyReminderMutation, useUpdateMyReminderMutation } from '../store/api/customerApi';
import { SLOTS } from './schedule-editor';
import { ampm, MEAL_BN } from '../lib/reminders';
import { COLORS, RADIUS } from '../constants/theme';

const DAYS = [
  { key: '', label: 'প্রতিদিন' },
  { key: '5', label: '5 দিন' },
  { key: '7', label: '7 দিন' },
  { key: '14', label: '14 দিন' },
  { key: '30', label: '30 দিন' },
];

/** "9", "9:30", "21.30" -> "09:30" on a 24-hour clock (pm adds 12 hours); null when it is not a time */
export const readTime = (text, pm) => {
  const m = String(text).trim().match(/^(\d{1,2})(?:[:.](\d{1,2}))?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h < 1 || h > 12 || min > 59) return null;
  h = (h % 12) + (pm ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

/**
 * Add or change one medicine time. On a medicine the pharmacy set, only the times and the pieces can change.
 * reminder = null: a new one. onSaved is called after the server has it, so the alarms can be set again.
 */
export function ReminderForm({ reminder: r, onClose, onSaved }) {
  const insets = useSafeAreaInsets();
  const mine = !r || r.source === 'customer';
  const [name, setName] = useState(r?.medicineName || '');
  const [times, setTimes] = useState(r?.times || ['08:00', '21:00']);
  const [meal, setMeal] = useState(r ? r.meal || '' : 'after');
  const [perDose, setPerDose] = useState(r ? (r.qtyPerDose ? String(r.qtyPerDose) : '') : '1');
  const startStock = r?.stock ? String(r.stock.left) : '';
  const [stock, setStock] = useState(startStock);
  const [days, setDays] = useState(r?.days ? String(r.days) : '');
  const [other, setOther] = useState('');
  const [pm, setPm] = useState(false);
  const [error, setError] = useState('');
  const [add, { isLoading: adding }] = useAddMyReminderMutation();
  const [update, { isLoading: updating }] = useUpdateMyReminderMutation();

  const toggle = (t) => setTimes((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t].sort()));
  const addOther = () => {
    const t = readTime(other, pm);
    if (!t) return setError('সময় এভাবে লিখুন: 9:30');
    setError('');
    if (!times.includes(t)) toggle(t);
    setOther('');
  };
  const number = (v) => (v.trim() === '' ? null : Number(v));

  const save = async () => {
    setError('');
    if (mine && name.trim().length < 2) return setError('ওষুধের নাম লিখুন।');
    if (!times.length) return setError('অন্তত একটি সময় দিন।');
    if ([perDose, stock].some((v) => v.trim() !== '' && !(Number(v) >= 0))) return setError('সংখ্যা ঠিকমতো লিখুন।');
    const body = {
      times,
      qtyPerDose: number(perDose),
      // sent only when changed: an untouched number keeps counting down on its own
      ...(stock !== startStock ? { stockQty: number(stock) } : {}),
      ...(mine ? { medicineName: name.trim(), meal: meal || null, ...(days ? (days !== String(r?.days || '') ? { days: Number(days) } : {}) : { endDate: null }) } : {}),
    };
    try {
      if (r) await update({ id: r.id, ...body }).unwrap();
      else await add(body).unwrap();
      onSaved(r ? 'সেভ হয়েছে।' : `${name.trim()} যোগ হয়েছে।`);
    } catch (e) {
      setError(e?.message || 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const extra = times.filter((t) => !SLOTS.some((s) => s.time === t));
  // a course length that is not on the list (set earlier)
  const dayOptions = days && !DAYS.some((d) => d.key === days) ? [...DAYS, { key: days, label: `${days} দিন` }] : DAYS;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.top}>
          <Text style={styles.title}>{r ? (mine ? 'ওষুধের সময় বদলান' : r.medicineName) : 'ওষুধ যোগ করুন'}</Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel="বন্ধ করুন">
            <Ionicons name="close" size={22} color={COLORS.slate600} />
          </Pressable>
        </View>
        <KeyboardAwareScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40 }} bottomOffset={60} keyboardShouldPersistTaps="handled">
          {mine ? (
            <Field label="ওষুধের নাম" required icon="medkit-outline" value={name} onChangeText={(v) => setName(v.slice(0, 120))} placeholder="যেমন Napa 500" autoFocus={!r} />
          ) : (
            <Text style={styles.note}>এই ওষুধ ফার্মেসি লিখে দিয়েছে। আপনি সময় আর কত পিস আছে তা বদলাতে পারবেন।</Text>
          )}

          <Text style={styles.label}>কখন খাবেন?</Text>
          <View style={styles.wrap}>
            {SLOTS.map((s) => {
              const on = times.includes(s.time);
              return (
                <Pressable key={s.time} onPress={() => toggle(s.time)} style={[styles.slot, on && styles.on]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                  <Text style={[styles.slotText, on && styles.onText]}>{s.label}</Text>
                  <Text style={[styles.slotSub, on && styles.onText]}>{ampm(s.time)}</Text>
                </Pressable>
              );
            })}
          </View>
          {extra.length ? (
            <View style={[styles.wrap, { marginTop: 8 }]}>
              {extra.map((t) => (
                <Pressable key={t} onPress={() => toggle(t)} style={[styles.chip, styles.on]} accessibilityRole="button" accessibilityLabel={`${ampm(t)} সরান`}>
                  <Text style={[styles.chipText, styles.onText]}>{ampm(t)}</Text>
                  <Ionicons name="close" size={14} color={COLORS.white} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.other}>
            <TextInput value={other} onChangeText={setOther} placeholder="অন্য সময়, যেমন 9:30" placeholderTextColor={COLORS.slate400} keyboardType="numbers-and-punctuation" style={styles.otherInput} onSubmitEditing={addOther} accessibilityLabel="অন্য সময়" />
            <Pressable onPress={() => setPm((v) => !v)} style={styles.ampm} accessibilityRole="button" accessibilityLabel={pm ? 'PM, বদলাতে চাপুন' : 'AM, বদলাতে চাপুন'}>
              <Text style={styles.ampmText}>{pm ? 'PM' : 'AM'}</Text>
            </Pressable>
            <Pressable onPress={addOther} disabled={!other.trim()} style={[styles.otherAdd, !other.trim() && { opacity: 0.4 }]} accessibilityRole="button">
              <Text style={styles.otherAddText}>যোগ</Text>
            </Pressable>
          </View>

          {mine ? (
            <>
              <Text style={styles.label}>খাবারের আগে না পরে?</Text>
              <View style={styles.wrap}>
                {Object.entries(MEAL_BN).map(([k, label]) => {
                  const on = meal === k;
                  return (
                    <Pressable key={k} onPress={() => setMeal(on ? '' : k)} style={[styles.chip, on && styles.on]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <Text style={[styles.chipText, on && styles.onText]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.label}>কত দিন?</Text>
              <View style={styles.wrap}>
                {dayOptions.map((d) => {
                  const on = days === d.key;
                  return (
                    <Pressable key={d.key || 'always'} onPress={() => setDays(d.key)} style={[styles.chip, on && styles.on]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <Text style={[styles.chipText, on && styles.onText]}>{d.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <View style={styles.two}>
            <Field label="প্রতিবার কত পিস" value={perDose} onChangeText={setPerDose} keyboardType="decimal-pad" placeholder="1" style={{ flex: 1, minWidth: 0 }} />
            <Field label="এখন কত পিস আছে" value={stock} onChangeText={setStock} keyboardType="decimal-pad" placeholder="যেমন 20" style={{ flex: 1, minWidth: 0 }} />
          </View>
          <Text style={styles.hint}>কত পিস আছে লিখলে ওষুধ শেষ হওয়ার আগে জানিয়ে দেব।</Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <PrimaryButton title="সেভ করুন" icon="checkmark" onPress={save} loading={adding || updating} tone="#6D28D9" style={{ marginTop: 18 }} />
        </KeyboardAwareScrollView>
      </View>
    </Modal>
  );
}

const PURPLE = '#6D28D9';
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingBottom: 6 },
  title: { flex: 1, fontSize: 19, fontWeight: '900', color: COLORS.dark },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 19, color: COLORS.slate600 },
  label: { fontSize: 13, fontWeight: '800', color: COLORS.slate700, marginTop: 18, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { flex: 1, minWidth: 90, paddingVertical: 12, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white, alignItems: 'center' },
  slotText: { fontSize: 15, fontWeight: '900', color: COLORS.slate700 },
  slotSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  on: { backgroundColor: PURPLE, borderColor: PURPLE },
  onText: { color: COLORS.white },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.slate700 },
  other: { flexDirection: 'row', gap: 8, marginTop: 10 },
  otherInput: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white, paddingHorizontal: 14, fontSize: 14, color: COLORS.dark },
  ampm: { width: 54, height: 44, borderRadius: 14, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center' },
  ampmText: { fontSize: 13.5, fontWeight: '900', color: PURPLE },
  otherAdd: { paddingHorizontal: 16, height: 44, borderRadius: 14, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  otherAddText: { fontSize: 13.5, fontWeight: '800', color: COLORS.white },
  two: { flexDirection: 'row', gap: 12, marginTop: 18 },
  hint: { fontSize: 12, color: COLORS.slate500, marginTop: 6 },
  error: { fontSize: 13, fontWeight: '700', color: COLORS.accent, marginTop: 12 },
});
