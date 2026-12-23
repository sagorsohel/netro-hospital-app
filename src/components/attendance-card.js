import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCheckInMutation, useCheckOutMutation, useGetMyAttendanceTodayQuery } from '../store/api/attendanceApi';
import { collectProof, getDeviceId, openAppSettings, prettyHHMM, dhakaTime, minutesText, DAY_STATUS } from '../lib/attendance';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

/** what to show the person for each refusal, and what they can do about it */
const FIX = {
  PERMISSION_BLOCKED: { icon: 'settings-outline', action: 'settings' },
  PERMISSION_DENIED: { icon: 'location-outline' },
  LOCATION_OFF: { icon: 'location-outline' },
  WIFI_NOT_CONNECTED: { icon: 'wifi-outline' },
  WIFI_MISMATCH: { icon: 'wifi-outline' },
  WIFI_UNKNOWN_ROUTER: { icon: 'wifi-outline' },
  WIFI_UNVERIFIED: { icon: 'wifi-outline' },
  OUT_OF_RANGE: { icon: 'navigate-outline' },
  LOW_ACCURACY: { icon: 'navigate-outline' },
  LOCATION_REQUIRED: { icon: 'location-outline' },
  MOCK_LOCATION: { icon: 'warning-outline' },
  DEVICE_PENDING: { icon: 'phone-portrait-outline' },
  DEVICE_BLOCKED: { icon: 'ban-outline' },
};

const STEP_TEXT = { reading: 'Wi-Fi আর লোকেশন দেখা হচ্ছে…', sending: 'সার্ভারে পাঠানো হচ্ছে…' };

/**
 * Home screen card: today's attendance and the Check in / Check out button.
 * Owner/manager also get a link to set it up (Wi-Fi, location, times, phones).
 */
export function AttendanceCard() {
  const router = useRouter();
  const [deviceId, setDeviceId] = useState(null);
  useEffect(() => {
    getDeviceId().then(setDeviceId).catch(() => setDeviceId(''));
  }, []);
  const { data, isLoading, refetch } = useGetMyAttendanceTodayQuery(deviceId || undefined, { skip: deviceId === null, pollingInterval: 60000, refetchOnFocus: true });
  const [checkIn] = useCheckInMutation();
  const [checkOut] = useCheckOutMutation();
  const [step, setStep] = useState(null);
  const [problem, setProblem] = useState(null);
  const [done, setDone] = useState(null);
  const [earlyAsk, setEarlyAsk] = useState(null); // { minutes, proof }
  const [note, setNote] = useState('');

  const run = useCallback(
    async (kind, extra = {}, readyProof = null) => {
      setProblem(null);
      setDone(null);
      try {
        setStep('reading');
        const proof = readyProof || (await collectProof());
        setStep('sending');
        const fn = kind === 'in' ? checkIn : checkOut;
        const res = await fn({ ...proof, ...extra }).unwrap();
        setDone(res.message);
        setEarlyAsk(null);
        setNote('');
      } catch (e) {
        const code = e?.code || e?.data?.errors?.[0]?.code;
        if (code === 'EARLY_NOTE_REQUIRED') {
          const minutes = e?.data?.errors?.[0]?.earlyMinutes;
          // ask for the reason, then send again with the same proof (still at the pharmacy)
          setEarlyAsk({ minutes, proof: null });
        } else {
          setProblem({ code, message: e?.message || e?.data?.message || 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।' });
        }
        refetch();
      } finally {
        setStep(null);
      }
    },
    [checkIn, checkOut, refetch]
  );

  if (isLoading || deviceId === null) {
    return (
      <View style={[styles.card, SHADOW.card, styles.center]}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }
  if (!data) return null;

  const manage = data.isManager ? (
    <Pressable onPress={() => router.push('/pharmacy/attendance-admin')} style={({ pressed }) => [styles.manage, pressed && { opacity: 0.7 }]} accessibilityRole="button">
      <Ionicons name="settings-outline" size={15} color={COLORS.secondary} />
      <Text style={styles.manageText}>{data.enabled ? 'হাজিরা ম্যানেজ করুন' : 'অ্যাপে হাজিরা চালু করুন'}</Text>
      {data.setupIssues?.length ? <View style={styles.dot} /> : null}
      <Ionicons name="chevron-forward" size={15} color={COLORS.secondary} />
    </Pressable>
  ) : null;

  // not switched on (staff see nothing), or this person never needs to check in (owner)
  if (!data.enabled || data.exempt) {
    if (!manage) return null;
    return (
      <View style={[styles.card, SHADOW.card]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: COLORS.secondarySoft }]}>
            <Ionicons name="finger-print" size={20} color={COLORS.secondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>স্টাফ হাজিরা</Text>
            <Text style={styles.sub}>{data.enabled ? 'আপনার হাজিরা লাগে না' : 'স্টাফরা ফার্মেসির Wi-Fi থেকে অ্যাপে হাজিরা দেবে'}</Text>
          </View>
        </View>
        {manage}
      </View>
    );
  }

  const r = data.record;
  const s = data.settings;
  const status = r ? DAY_STATUS[r.dayStatus] : null;
  const busy = Boolean(step);
  const fix = problem ? FIX[problem.code] || { icon: 'alert-circle-outline' } : null;

  let main = null;
  if (data.canCheckIn) {
    main = (
      <Pressable onPress={() => run('in')} disabled={busy} style={({ pressed }) => [styles.btn, { backgroundColor: COLORS.primary }, (pressed || busy) && { opacity: 0.85 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="log-in-outline" size={20} color={COLORS.white} />}
        <Text style={styles.btnText}>{busy ? STEP_TEXT[step] : 'চেক-ইন করুন'}</Text>
      </Pressable>
    );
  } else if (data.canCheckOut) {
    main = (
      <Pressable onPress={() => run('out')} disabled={busy} style={({ pressed }) => [styles.btn, { backgroundColor: COLORS.secondary }, (pressed || busy) && { opacity: 0.85 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="log-out-outline" size={20} color={COLORS.white} />}
        <Text style={styles.btnText}>{busy ? STEP_TEXT[step] : 'চেক-আউট করুন'}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, SHADOW.card]}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: COLORS.primarySoft }]}>
          <Ionicons name="finger-print" size={20} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>আজকের হাজিরা</Text>
          <Text style={styles.sub}>
            In {prettyHHMM(s.checkInStart)}–{prettyHHMM(s.checkInEnd)} · Out {prettyHHMM(s.checkOutStart)}–{prettyHHMM(s.checkOutEnd)}
          </Text>
        </View>
        {status ? (
          <View style={[styles.pill, { backgroundColor: status.bg }]}>
            <Text style={[styles.pillText, { color: status.fg }]}>{status.label}</Text>
          </View>
        ) : null}
      </View>

      {data.offDay ? <Text style={styles.note}>আজ সাপ্তাহিক ছুটির দিন। কাজ করলে চেক-ইন করতে পারেন।</Text> : null}

      {r?.checkInAt ? (
        <View style={styles.times}>
          <View style={styles.timeBox}>
            <Text style={styles.timeLabel}>চেক-ইন</Text>
            <Text style={styles.timeValue}>{dhakaTime(r.checkInAt)}</Text>
            {r.lateMinutes ? <Text style={[styles.timeMeta, { color: COLORS.amber }]}>{minutesText(r.lateMinutes)} দেরি</Text> : <Text style={styles.timeMeta}>সময়মতো</Text>}
          </View>
          <View style={styles.timeBox}>
            <Text style={styles.timeLabel}>চেক-আউট</Text>
            <Text style={styles.timeValue}>{r.checkOutAt ? dhakaTime(r.checkOutAt) : '—'}</Text>
            {r.checkOutAt ? (
              <Text style={[styles.timeMeta, r.earlyMinutes ? { color: COLORS.amber } : null]}>
                {r.earlyMinutes ? `${minutesText(r.earlyMinutes)} আগে` : `কাজ ${minutesText(r.workedMinutes)}`}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {!r?.checkInAt && data.checkInBlockedReason ? <Text style={styles.note}>{data.checkInBlockedReason}</Text> : null}
      {data.device?.status === 'pending' ? <Text style={[styles.note, { color: COLORS.amber }]}>এই ফোনটা অনুমোদনের অপেক্ষায় আছে। মালিক/ম্যানেজারকে বলুন।</Text> : null}

      {main}

      {done ? (
        <View style={[styles.msg, { backgroundColor: COLORS.primarySoft }]}>
          <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
          <Text style={[styles.msgText, { color: COLORS.primaryDeep }]}>{done}</Text>
        </View>
      ) : null}
      {problem ? (
        <View style={[styles.msg, { backgroundColor: COLORS.accentSoft }]}>
          <Ionicons name={fix.icon} size={18} color={COLORS.accent} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.msgText, { color: COLORS.accent }]}>{problem.message}</Text>
            {fix.action === 'settings' ? (
              <Pressable onPress={openAppSettings} accessibilityRole="button">
                <Text style={styles.link}>সেটিংস খুলুন</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.footer}>
        <Pressable onPress={() => router.push('/pharmacy/attendance')} style={({ pressed }) => [styles.manage, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <Ionicons name="calendar-outline" size={15} color={COLORS.secondary} />
          <Text style={styles.manageText}>আমার হাজিরার হিসাব</Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.secondary} />
        </Pressable>
        {manage}
      </View>

      <Modal visible={Boolean(earlyAsk)} transparent animationType="fade" onRequestClose={() => setEarlyAsk(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>আগে বের হচ্ছেন</Text>
            <Text style={styles.sheetSub}>
              ডিউটি শেষ হওয়ার {earlyAsk?.minutes ? minutesText(earlyAsk.minutes) : ''} আগে চেক-আউট করছেন। কারণ লিখুন, ম্যানেজার দেখতে পাবেন।
            </Text>
            <TextInput value={note} onChangeText={setNote} placeholder="যেমন: ডাক্তারের কাছে যেতে হবে" style={styles.input} multiline maxLength={300} />
            <View style={styles.sheetRow}>
              <Pressable onPress={() => setEarlyAsk(null)} style={[styles.sheetBtn, { backgroundColor: COLORS.slate100 }]}>
                <Text style={[styles.sheetBtnText, { color: COLORS.slate700 }]}>বাতিল</Text>
              </Pressable>
              <Pressable
                onPress={() => run('out', { note: note.trim() })}
                disabled={note.trim().length < 3 || busy}
                style={[styles.sheetBtn, { backgroundColor: COLORS.secondary }, (note.trim().length < 3 || busy) && { opacity: 0.5 }]}
              >
                {busy ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.sheetBtnText}>চেক-আউট</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12, gap: 10 },
  center: { alignItems: 'center', justifyContent: 'center', minHeight: 80 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  sub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 12, fontWeight: '800' },
  note: { fontSize: 12.5, color: COLORS.slate600, lineHeight: 18 },
  times: { flexDirection: 'row', gap: 10 },
  timeBox: { flex: 1, backgroundColor: COLORS.slate50, borderRadius: RADIUS.md, padding: 10 },
  timeLabel: { fontSize: 11, color: COLORS.slate500, fontWeight: '700' },
  timeValue: { fontSize: 18, fontWeight: '800', color: COLORS.dark, marginTop: 2 },
  timeMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: RADIUS.md, paddingVertical: 14 },
  btnText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  msg: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: RADIUS.md, alignItems: 'flex-start' },
  msgText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
  link: { fontSize: 12.5, fontWeight: '800', color: COLORS.secondary, textDecorationLine: 'underline' },
  footer: { gap: 2 },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  manageText: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.accent },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 18, gap: 10 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: COLORS.dark },
  sheetSub: { fontSize: 13, color: COLORS.slate600, lineHeight: 19 },
  input: { minHeight: 70, borderWidth: 1, borderColor: COLORS.slate200, borderRadius: RADIUS.md, padding: 10, fontSize: 14, textAlignVertical: 'top', color: COLORS.dark },
  sheetRow: { flexDirection: 'row', gap: 10 },
  sheetBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, paddingVertical: 12 },
  sheetBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
});
