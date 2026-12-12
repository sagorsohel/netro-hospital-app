import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSelector } from 'react-redux';
import { PharmacyHeader } from '../../../components/pharmacy-ui';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { useGetMyRemindersQuery } from '../../../store/api/customerApi';
import { alarmPermission, ampm, dhakaNow, getTaken, MEAL_BN, MEAL_EN, remindersSupported, scheduleOf, setTaken, syncReminders } from '../../../lib/reminders';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const nice = (ymd) => {
  if (!ymd) return '';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [, m, d] = ymd.split('-').map(Number);
  return `${d} ${M[m - 1]}`;
};
const minutesOf = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const STATE = {
  running: { label: 'Running', tone: COLORS.primary, soft: COLORS.primarySoft },
  upcoming: { label: 'Starts later', tone: COLORS.secondary, soft: COLORS.secondarySoft },
  finished: { label: 'Finished', tone: COLORS.slate500, soft: COLORS.slate100 },
  paused: { label: 'Paused', tone: COLORS.amber, soft: COLORS.amberSoft },
};

/** Medicine times set by the main branch: today's alarms, tick "taken", and the full list */
export default function RemindersScreen() {
  const token = useSelector((s) => s.auth.token);
  const { data, isLoading, isFetching, error, refetch } = useGetMyRemindersQuery(undefined, { refetchOnFocus: true });
  const list = data?.reminders || [];
  const [permission, setPermission] = useState(null);
  const [turningOn, setTurningOn] = useState(false);
  const [taken, setTakenState] = useState([]);
  const [now, setNow] = useState(dhakaNow());

  const today = now.date;
  const schedule = useMemo(() => scheduleOf(list, today), [list, today]);
  const next = schedule.find((s) => s.time > now.hhmm);

  useEffect(() => {
    const t = setInterval(() => setNow(dhakaNow()), 30000);
    return () => clearInterval(t);
  }, []);
  useFocusEffect(
    useCallback(() => {
      alarmPermission(false).then(setPermission);
      getTaken(dhakaNow().date).then(setTakenState);
    }, [])
  );

  const turnOn = async () => {
    setTurningOn(true);
    const r = await syncReminders(token, { ask: true });
    setPermission(r?.permission || (await alarmPermission(false)));
    setTurningOn(false);
  };
  const toggleTaken = async (time, id) => {
    const key = `${time}|${id}`;
    const nextKeys = taken.includes(key) ? taken.filter((k) => k !== key) : [...taken, key];
    setTakenState(nextKeys);
    await setTaken(today, nextKeys);
  };

  const alarmsOn = permission === 'granted';
  const doneCount = schedule.reduce((a, s) => a + s.meds.filter((m) => taken.includes(`${s.time}|${m.id}`)).length, 0);
  const totalCount = schedule.reduce((a, s) => a + s.meds.length, 0);
  const minsLeft = next ? minutesOf(next.time) - minutesOf(now.hhmm) : null;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: 130 }}
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => { refetch(); syncReminders(token); }} tintColor={COLORS.primary} />}
      showsVerticalScrollIndicator={false}
    >
      <PharmacyHeader height={170} subtitle="ওষুধ খাওয়ার সময়" title="Medicine times" />
      <View style={styles.body}>
        {isLoading ? (
          <LoadingState label="Loading your medicines…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : !list.length ? (
          <View style={[styles.empty, SHADOW.card]}>
            <View style={styles.emptyIcon}>
              <Ionicons name="alarm-outline" size={34} color="#7C3AED" />
            </View>
            <Text style={styles.emptyTitle}>No medicine times yet</Text>
            <Text style={styles.emptyText}>
              Ask at the Netro pharmacy (main branch) to set your medicine times. Your phone will ring an alarm when it's time.
            </Text>
            <Text style={styles.emptyBn}>ফার্মেসিতে বললে ওষুধ খাওয়ার সময় সেট করে দেবে।</Text>
          </View>
        ) : (
          <>
            {/* alarm status */}
            {remindersSupported && permission !== null && !alarmsOn ? (
              <Pressable onPress={turnOn} disabled={turningOn} style={({ pressed }) => [styles.warn, pressed && { opacity: 0.9 }]} accessibilityRole="button">
                <Ionicons name="notifications-off" size={22} color="#92400e" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warnTitle}>Alarms are off · অ্যালার্ম বন্ধ</Text>
                  <Text style={styles.warnText}>{turningOn ? 'Turning on…' : 'Tap to allow notifications so your phone rings at medicine time.'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#92400e" />
              </Pressable>
            ) : remindersSupported && alarmsOn ? (
              <View style={styles.ok}>
                <Ionicons name="alarm" size={18} color={COLORS.primaryDeep} />
                <Text style={styles.okText}>Alarms are on. Your phone rings at each time, even without internet.</Text>
              </View>
            ) : null}

            {/* next dose */}
            <View style={[styles.next, SHADOW.float]}>
              <View style={styles.nextGlow} />
              <Text style={styles.nextLabel}>{next ? 'NEXT MEDICINE' : schedule.length ? 'ALL DONE FOR TODAY' : 'NOTHING TODAY'}</Text>
              {next ? (
                <>
                  <Text style={styles.nextTime}>{ampm(next.time)}</Text>
                  <Text style={styles.nextIn}>
                    in {minsLeft >= 60 ? `${Math.floor(minsLeft / 60)} h ${minsLeft % 60} min` : `${minsLeft} min`}
                  </Text>
                  <Text style={styles.nextMeds} numberOfLines={2}>
                    {next.meds.map((m) => [m.medicineName, m.dose].filter(Boolean).join(' ')).join(' · ')}
                  </Text>
                </>
              ) : (
                <Text style={styles.nextMeds}>{schedule.length ? 'আজকের সব ওষুধের সময় শেষ। Get well soon!' : 'No medicine is set for today.'}</Text>
              )}
              {totalCount ? (
                <View style={styles.progress}>
                  <View style={[styles.progressFill, { width: `${(doneCount / totalCount) * 100}%` }]} />
                </View>
              ) : null}
              {totalCount ? <Text style={styles.progressText}>{doneCount} of {totalCount} taken today</Text> : null}
            </View>

            {/* today's timeline */}
            {schedule.length ? (
              <Card style={{ marginTop: 14 }}>
                <SectionTitle icon="today" title="Today" hint={`আজ · ${nice(today)}`} tone="#7C3AED" />
                {schedule.map((s, i) => {
                  const past = s.time <= now.hhmm;
                  return (
                    <View key={s.time} style={[styles.slot, i > 0 && styles.slotBorder]}>
                      <View style={[styles.slotTime, s === next && styles.slotTimeNext]}>
                        <Text style={[styles.slotTimeText, s === next && { color: COLORS.white }]}>{ampm(s.time)}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 8 }}>
                        {s.meds.map((m) => {
                          const done = taken.includes(`${s.time}|${m.id}`);
                          return (
                            <Pressable
                              key={m.id}
                              onPress={() => toggleTaken(s.time, m.id)}
                              style={styles.medRow}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: done }}
                              accessibilityLabel={`${m.medicineName} at ${ampm(s.time)}, ${done ? 'taken' : 'not taken'}`}
                            >
                              <Ionicons
                                name={done ? 'checkmark-circle' : past ? 'alert-circle-outline' : 'ellipse-outline'}
                                size={24}
                                color={done ? COLORS.primary : past ? COLORS.amber : COLORS.slate300}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.medName, done && styles.medDone]}>{m.medicineName}</Text>
                                <Text style={styles.medSub}>{[m.dose, m.meal ? MEAL_BN[m.meal] : null].filter(Boolean).join(' · ')}</Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
                <Text style={styles.hint}>Tap a medicine when you take it. খেলে টিক দিন।</Text>
              </Card>
            ) : null}

            {/* all medicines */}
            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="medkit" title="My medicines" hint="Set by the pharmacy" />
              {list.map((r, i) => {
                const st = STATE[r.state] || STATE.running;
                return (
                  <View key={r.id} style={[styles.rem, i > 0 && styles.slotBorder, r.state === 'finished' && { opacity: 0.6 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.medName, { flex: 1 }]}>{r.medicineName}</Text>
                      <View style={[styles.chip, { backgroundColor: st.soft }]}>
                        <Text style={[styles.chipText, { color: st.tone }]}>{st.label}</Text>
                      </View>
                    </View>
                    {r.generic ? <Text style={styles.medSub}>{r.generic}</Text> : null}
                    <View style={styles.times}>
                      {r.times.map((t) => (
                        <View key={t} style={styles.timeChip}>
                          <Ionicons name="alarm-outline" size={12} color="#6D28D9" />
                          <Text style={styles.timeChipText}>{ampm(t)}</Text>
                        </View>
                      ))}
                    </View>
                    <Text style={styles.remLine}>
                      {[r.dose, r.meal ? `${MEAL_BN[r.meal]} (${MEAL_EN[r.meal]})` : null].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={styles.remDates}>
                      {nice(r.startDate)} → {r.endDate ? `${nice(r.endDate)} · ${r.days} days` : 'every day'}
                    </Text>
                    {r.note ? <Text style={styles.remNote}>“{r.note}”</Text> : null}
                  </View>
                );
              })}
            </Card>

            {data?.pharmacy?.phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${data.pharmacy.phone}`)} style={({ pressed }) => [styles.call, pressed && { opacity: 0.9 }]} accessibilityRole="button">
                <Ionicons name="call" size={17} color={COLORS.white} />
                <Text style={styles.callText}>Change a time? Call {data.pharmacy.name || 'the pharmacy'}</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  body: { paddingHorizontal: 18, marginTop: -8 },
  empty: { alignItems: 'center', padding: 24, borderRadius: RADIUS.xl, backgroundColor: COLORS.white, gap: 6 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  emptyText: { fontSize: 13, color: COLORS.slate500, textAlign: 'center', lineHeight: 19 },
  emptyBn: { fontSize: 12.5, color: '#6D28D9', textAlign: 'center', marginTop: 4 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.amberSoft, marginBottom: 12 },
  warnTitle: { fontSize: 14, fontWeight: '900', color: '#92400e' },
  warnText: { fontSize: 12, color: '#92400e', marginTop: 2 },
  ok: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.primarySoft, marginBottom: 12 },
  okText: { flex: 1, fontSize: 12, color: COLORS.primaryInk, fontWeight: '600' },
  next: { borderRadius: RADIUS.xl, padding: 20, backgroundColor: '#5B21B6', overflow: 'hidden' },
  nextGlow: { position: 'absolute', right: -50, top: -50, width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(255,255,255,0.08)' },
  nextLabel: { fontSize: 10.5, letterSpacing: 1.5, fontWeight: '800', color: 'rgba(255,255,255,0.7)' },
  nextTime: { fontSize: 38, fontWeight: '900', color: COLORS.white, marginTop: 4, fontVariant: ['tabular-nums'] },
  nextIn: { fontSize: 13, color: '#DDD6FE', fontWeight: '700' },
  nextMeds: { fontSize: 14, color: COLORS.white, marginTop: 10, fontWeight: '600', lineHeight: 20 },
  progress: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 14, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: '#C4B5FD' },
  progressText: { fontSize: 11.5, color: '#DDD6FE', marginTop: 6, fontWeight: '600' },
  slot: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  slotBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  slotTime: { width: 78, height: 32, borderRadius: 16, backgroundColor: '#EDE9FE', alignItems: 'center', justifyContent: 'center' },
  slotTimeNext: { backgroundColor: '#7C3AED' },
  slotTimeText: { fontSize: 12.5, fontWeight: '900', color: '#5B21B6' },
  medRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medName: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  medDone: { color: COLORS.slate400, textDecorationLine: 'line-through' },
  medSub: { fontSize: 12, color: COLORS.slate500, marginTop: 1 },
  hint: { fontSize: 11.5, color: COLORS.slate400, textAlign: 'center', marginTop: 6 },
  rem: { paddingVertical: 12, gap: 3 },
  chip: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  chipText: { fontSize: 10.5, fontWeight: '800' },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  timeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#EDE9FE' },
  timeChipText: { fontSize: 12, fontWeight: '800', color: '#5B21B6' },
  remLine: { fontSize: 12.5, color: COLORS.slate700, marginTop: 4, fontWeight: '600' },
  remDates: { fontSize: 11.5, color: COLORS.slate500 },
  remNote: { fontSize: 12, color: '#6D28D9', fontStyle: 'italic', marginTop: 2 },
  call: { marginTop: 16, height: 50, borderRadius: 25, backgroundColor: COLORS.secondary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  callText: { color: COLORS.white, fontWeight: '800', fontSize: 13.5 },
});
