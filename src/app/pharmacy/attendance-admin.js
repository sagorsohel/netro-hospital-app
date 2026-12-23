import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { PharmacyHeader, NoAccess } from '../../components/pharmacy-ui';
import { Card, EmptyLine, ErrorState, LoadingState, SectionTitle } from '../../components/ui';
import {
  useAddAttendanceWifiMutation,
  useDecideAttendanceDeviceMutation,
  useGetAttendanceDailyQuery,
  useGetAttendanceDevicesQuery,
  useGetAttendanceSettingsQuery,
  useRemoveAttendanceWifiMutation,
  useSetAttendanceLocationMutation,
  useUpdateAttendanceSettingsMutation,
} from '../../store/api/attendanceApi';
import { collectProof, openAppSettings, readWifi, ensureLocationPermission, DAY_STATUS, FLAG_LABELS, dhakaTime, minutesText } from '../../lib/attendance';
import { COLORS, RADIUS } from '../../constants/theme';

const WEEK = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const TIME_FIELDS = [
  ['checkInStart', 'In শুরু'],
  ['checkInEnd', 'In শেষ'],
  ['checkOutStart', 'Out শুরু'],
  ['checkOutEnd', 'Out শেষ'],
];
const isHHMM = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');

/** Owner / manager: switch attendance on, save the pharmacy Wi-Fi and location (must be done inside the pharmacy), times, phones, today */
export default function AttendanceAdmin() {
  const router = useRouter();
  const user = useSelector((s) => s.auth.user);
  const allowed = user?.role === 'owner' || user?.role === 'manager';
  const { data, isLoading, isFetching, error, refetch } = useGetAttendanceSettingsQuery(undefined, { skip: !allowed });
  const { data: daily, refetch: refetchDaily } = useGetAttendanceDailyQuery(undefined, { skip: !allowed, pollingInterval: 60000 });
  const { data: devices = [] } = useGetAttendanceDevicesQuery('pending', { skip: !allowed });
  const [save, saving] = useUpdateAttendanceSettingsMutation();
  const [addWifi, addingWifi] = useAddAttendanceWifiMutation();
  const [removeWifi] = useRemoveAttendanceWifiMutation();
  const [setLocation, settingLoc] = useSetAttendanceLocationMutation();
  const [decide] = useDecideAttendanceDeviceMutation();

  const [form, setForm] = useState(null);
  const [current, setCurrent] = useState(null);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (data?.settings) {
      const s = data.settings;
      setForm({
        checkInStart: s.checkInStart,
        checkInEnd: s.checkInEnd,
        checkOutStart: s.checkOutStart,
        checkOutEnd: s.checkOutEnd,
        checkInOpensBefore: String(s.checkInOpensBefore),
        radiusM: String(s.radiusM),
        weeklyOffDays: s.weeklyOffDays || [],
      });
    }
  }, [data]);

  // which Wi-Fi is this phone on now
  const lookWifi = async () => {
    const perm = await ensureLocationPermission();
    if (perm !== 'granted') {
      setCurrent({ error: 'Wi-Fi-এর নাম পড়তে লোকেশন পারমিশন লাগবে।', blocked: perm === 'blocked' });
      return;
    }
    setCurrent(await readWifi());
  };
  useEffect(() => {
    if (allowed) lookWifi();
  }, [allowed]);

  if (!allowed) {
    return (
      <View style={styles.root}>
        <PharmacyHeader height={140} title="স্টাফ হাজিরা" />
        <View style={styles.body}>
          <NoAccess page="Attendance settings" />
        </View>
      </View>
    );
  }

  const show = (ok, text) => setMsg({ ok, text });
  const fail = (e) => show(false, e?.message || e?.data?.message || 'কিছু একটা সমস্যা হয়েছে।');

  const saveWifi = async () => {
    setMsg(null);
    try {
      const p = await collectProof();
      if (!p.ssid || !p.bssid) {
        show(false, 'Wi-Fi-এর নাম বা রাউটার আইডি পড়া যায়নি। ফার্মেসির Wi-Fi-তে কানেক্ট করে, লোকেশন অন রেখে আবার চেষ্টা করুন।');
        return;
      }
      const res = await addWifi({ ssid: p.ssid, bssid: p.bssid, lat: p.lat, lng: p.lng, accuracy: p.accuracy, mocked: p.mocked }).unwrap();
      show(true, res.data?.locationSaved ? `"${p.ssid}" সেভ হয়েছে, আর ফার্মেসির লোকেশনও সেট হয়েছে।` : `"${p.ssid}" সেভ হয়েছে।`);
      lookWifi();
    } catch (e) {
      fail(e);
    }
  };

  const saveLocation = async () => {
    setMsg(null);
    try {
      const p = await collectProof();
      if (p.lat === null) {
        show(false, 'লোকেশন পাওয়া যায়নি। একটু পরে আবার চেষ্টা করুন।');
        return;
      }
      await setLocation({ lat: p.lat, lng: p.lng, accuracy: p.accuracy, mocked: p.mocked }).unwrap();
      show(true, `ফার্মেসির লোকেশন সেট হয়েছে (±${Math.round(p.accuracy || 0)} মিটার)।`);
    } catch (e) {
      fail(e);
    }
  };

  const toggle = async (enabled) => {
    setMsg(null);
    try {
      await save({ enabled }).unwrap();
      show(true, enabled ? 'অ্যাপে হাজিরা চালু হয়েছে। আজ থেকে অনুপস্থিতি গোনা হবে।' : 'অ্যাপে হাজিরা বন্ধ করা হয়েছে।');
    } catch (e) {
      fail(e);
    }
  };

  const saveTimes = async () => {
    setMsg(null);
    for (const [k, label] of TIME_FIELDS) {
      if (!isHHMM(form[k])) return show(false, `${label}: 24 ঘণ্টার সময় লিখুন, যেমন 09:00 বা 17:30।`);
    }
    try {
      await save({
        checkInStart: form.checkInStart,
        checkInEnd: form.checkInEnd,
        checkOutStart: form.checkOutStart,
        checkOutEnd: form.checkOutEnd,
        checkInOpensBefore: Number(form.checkInOpensBefore) || 0,
        radiusM: Number(form.radiusM) || 100,
        weeklyOffDays: form.weeklyOffDays,
      }).unwrap();
      show(true, 'সময় সেভ হয়েছে।');
    } catch (e) {
      fail(e);
    }
  };

  const confirmRemove = (w) =>
    Alert.alert('Wi-Fi মুছবেন?', `"${w.ssid}" মুছে দিলে এই রাউটার থেকে আর হাজিরা দেওয়া যাবে না।`, [
      { text: 'না', style: 'cancel' },
      { text: 'মুছুন', style: 'destructive', onPress: () => removeWifi(w.id).unwrap().catch(fail) },
    ]);

  const s = data?.settings;
  const networks = data?.networks || [];
  const savedHere = current?.bssid && networks.some((n) => n.bssid === String(current.bssid).toLowerCase());

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: 60 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => (refetch(), refetchDaily(), lookWifi())} tintColor={COLORS.primary} />}
    >
      <PharmacyHeader
        height={150}
        subtitle="মালিক / ম্যানেজার"
        title="স্টাফ হাজিরা"
        right={
          <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="close" size={20} color={COLORS.cream} />
          </Pressable>
        }
      />
      <View style={styles.body}>
        {isLoading || !form ? (
          <LoadingState label="লোড হচ্ছে…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : (
          <>
            {msg ? (
              <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
                <Ionicons name={msg.ok ? 'checkmark-circle' : 'alert-circle'} size={18} color={msg.ok ? COLORS.primary : COLORS.accent} />
                <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryDeep : COLORS.accent }]}>{msg.text}</Text>
              </View>
            ) : null}

            <Card>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.h}>অ্যাপ থেকে হাজিরা</Text>
                  <Text style={styles.sub}>{s.enabled ? `চালু (${s.startDate} থেকে)` : 'বন্ধ। আগে Wi-Fi আর লোকেশন সেট করুন।'}</Text>
                </View>
                <Switch value={Boolean(s.enabled)} onValueChange={toggle} disabled={saving.isLoading} trackColor={{ true: COLORS.primary }} />
              </View>
              <View style={styles.checks}>
                <Check ok={networks.length > 0} text="ফার্মেসির Wi-Fi সেভ করা" />
                <Check ok={Boolean(data.location)} text={data.location?.source === 'pharmacy' ? 'লোকেশন (ডেলিভারির ঠিকানা থেকে)' : 'ফার্মেসির লোকেশন সেট করা'} />
              </View>
            </Card>

            <Card style={styles.gap}>
              <SectionTitle icon="wifi" title="ফার্মেসির Wi-Fi" hint="ফার্মেসির ভেতরে থেকে সেভ করুন" />
              <View style={styles.now}>
                <Text style={styles.nowLabel}>এই ফোন এখন:</Text>
                {current?.error ? (
                  <Text style={[styles.nowText, { color: COLORS.accent }]}>
                    {current.error}{' '}
                    {current.blocked ? (
                      <Text style={styles.link} onPress={openAppSettings}>
                        সেটিংস খুলুন
                      </Text>
                    ) : null}
                  </Text>
                ) : current?.connected ? (
                  <Text style={styles.nowText}>
                    {current.ssid || 'নাম পড়া যায়নি'} {savedHere ? '✓ সেভ করা' : ''}
                  </Text>
                ) : (
                  <Text style={styles.nowText}>Wi-Fi-তে কানেক্টেড না</Text>
                )}
              </View>
              <Pressable onPress={saveWifi} disabled={addingWifi.isLoading || savedHere} style={({ pressed }) => [styles.btn, (pressed || addingWifi.isLoading || savedHere) && { opacity: 0.6 }]}>
                {addingWifi.isLoading ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />}
                <Text style={styles.btnText}>এই Wi-Fi সেভ করুন</Text>
              </Pressable>
              <Text style={styles.hint}>দুই ব্যান্ডের (2.4G/5G) রাউটার বা একাধিক রাউটার থাকলে প্রতিটায় কানেক্ট করে আলাদা সেভ করুন। পাসওয়ার্ড লাগে না।</Text>
              {networks.length === 0 ? (
                <EmptyLine text="এখনো কোনো Wi-Fi সেভ করা হয়নি।" />
              ) : (
                networks.map((w) => (
                  <View key={w.id} style={styles.listRow}>
                    <Ionicons name="wifi" size={16} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{w.ssid}</Text>
                      <Text style={styles.rowMeta}>
                        {w.bssid} · {w.addedByName || ''}
                      </Text>
                    </View>
                    <Pressable onPress={() => confirmRemove(w)} hitSlop={10} accessibilityLabel="Remove Wi-Fi">
                      <Ionicons name="trash-outline" size={18} color={COLORS.accent} />
                    </Pressable>
                  </View>
                ))
              )}
            </Card>

            <Card style={styles.gap}>
              <SectionTitle icon="location" title="ফার্মেসির লোকেশন" hint={`${s.radiusM} মিটারের মধ্যে থাকতে হবে`} />
              <Text style={styles.sub}>
                {data.location ? `সেট করা আছে (${Number(data.location.lat).toFixed(5)}, ${Number(data.location.lng).toFixed(5)})` : 'সেট করা হয়নি।'}
              </Text>
              <Pressable onPress={saveLocation} disabled={settingLoc.isLoading} style={({ pressed }) => [styles.btn, { backgroundColor: COLORS.secondary }, (pressed || settingLoc.isLoading) && { opacity: 0.6 }]}>
                {settingLoc.isLoading ? <ActivityIndicator color={COLORS.white} /> : <Ionicons name="navigate-outline" size={18} color={COLORS.white} />}
                <Text style={styles.btnText}>এখানে ফার্মেসির লোকেশন সেট করুন</Text>
              </Pressable>
            </Card>

            <Card style={styles.gap}>
              <SectionTitle icon="time" title="ডিউটির সময়" hint="24 ঘণ্টা, যেমন 09:00" />
              <View style={styles.timeGrid}>
                {TIME_FIELDS.map(([k, label]) => (
                  <View key={k} style={styles.timeCell}>
                    <Text style={styles.inputLabel}>{label}</Text>
                    <TextInput value={form[k]} onChangeText={(v) => setForm((f) => ({ ...f, [k]: v }))} style={styles.input} placeholder="09:00" maxLength={5} keyboardType="numbers-and-punctuation" />
                  </View>
                ))}
                <View style={styles.timeCell}>
                  <Text style={styles.inputLabel}>কত মিনিট আগে চেক-ইন খুলবে</Text>
                  <TextInput value={form.checkInOpensBefore} onChangeText={(v) => setForm((f) => ({ ...f, checkInOpensBefore: v.replace(/\D/g, '') }))} style={styles.input} keyboardType="number-pad" maxLength={3} />
                </View>
                <View style={styles.timeCell}>
                  <Text style={styles.inputLabel}>দূরত্ব (মিটার)</Text>
                  <TextInput value={form.radiusM} onChangeText={(v) => setForm((f) => ({ ...f, radiusM: v.replace(/\D/g, '') }))} style={styles.input} keyboardType="number-pad" maxLength={4} />
                </View>
              </View>
              <Text style={styles.inputLabel}>সাপ্তাহিক ছুটি</Text>
              <View style={styles.days}>
                {WEEK.map((d, i) => {
                  const on = form.weeklyOffDays.includes(i);
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setForm((f) => ({ ...f, weeklyOffDays: on ? f.weeklyOffDays.filter((x) => x !== i) : [...f.weeklyOffDays, i] }))}
                      style={[styles.dayChip, on && styles.dayOn]}
                    >
                      <Text style={[styles.dayText, on && { color: COLORS.white }]}>{d}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.hint}>In শেষের পরে এলে Late ধরা হবে (কত মিনিট দেরি সেটাও)। Out শুরুর আগে গেলে কারণ লিখতে হবে।</Text>
              <Pressable onPress={saveTimes} disabled={saving.isLoading} style={({ pressed }) => [styles.btn, (pressed || saving.isLoading) && { opacity: 0.6 }]}>
                <Text style={styles.btnText}>সময় সেভ করুন</Text>
              </Pressable>
            </Card>

            {devices.length > 0 ? (
              <Card style={styles.gap}>
                <SectionTitle icon="phone-portrait" title="নতুন ফোন অনুমোদন" tone={COLORS.amber} />
                {devices.map((d) => (
                  <View key={d.id} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{d.userName}</Text>
                      <Text style={styles.rowMeta}>{d.deviceName || d.deviceId}</Text>
                    </View>
                    <Pressable onPress={() => decide({ id: d.id, status: 'blocked' }).unwrap().catch(fail)} style={[styles.smallBtn, { backgroundColor: COLORS.accentSoft }]}>
                      <Text style={[styles.smallText, { color: COLORS.accent }]}>ব্লক</Text>
                    </Pressable>
                    <Pressable onPress={() => decide({ id: d.id, status: 'approved' }).unwrap().catch(fail)} style={[styles.smallBtn, { backgroundColor: COLORS.primary }]}>
                      <Text style={[styles.smallText, { color: COLORS.white }]}>অনুমোদন</Text>
                    </Pressable>
                  </View>
                ))}
              </Card>
            ) : null}

            <Card style={styles.gap}>
              <SectionTitle icon="people" title="আজকের হাজিরা" hint={daily ? `${daily.totals.present}/${daily.totals.staff} উপস্থিত` : ''} />
              {!daily || daily.staff.length === 0 ? (
                <EmptyLine text="কোনো স্টাফ নেই।" />
              ) : (
                daily.staff.map((x) => {
                  const st = DAY_STATUS[x.status] || DAY_STATUS.not_yet;
                  const r = x.record;
                  return (
                    <View key={x.user.id} style={styles.listRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{x.user.name}</Text>
                        <Text style={styles.rowMeta}>
                          {r?.checkInAt ? `In ${dhakaTime(r.checkInAt)}` : ''}
                          {r?.lateMinutes ? ` (${minutesText(r.lateMinutes)} দেরি)` : ''}
                          {r?.checkOutAt ? ` · Out ${dhakaTime(r.checkOutAt)}` : ''}
                          {r?.note ? ` · ${r.note}` : ''}
                        </Text>
                        {(r?.flags || []).length ? <Text style={styles.flag}>{r.flags.map((f) => FLAG_LABELS[f] || f).join(' · ')}</Text> : null}
                      </View>
                      <View style={[styles.pill, { backgroundColor: st.bg }]}>
                        <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
                      </View>
                    </View>
                  );
                })
              )}
              <Text style={styles.hint}>মাসিক রিপোর্ট, CSV আর হাতে সংশোধন ফার্মেসি ওয়েব প্যানেলের Attendance পেজে।</Text>
            </Card>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Check({ ok, text }) {
  return (
    <View style={styles.checkRow}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={ok ? COLORS.primary : COLORS.slate400} />
      <Text style={[styles.checkText, !ok && { color: COLORS.slate500 }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  back: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  body: { paddingHorizontal: 18, marginTop: -6 },
  gap: { marginTop: 12 },
  msg: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: RADIUS.md, alignItems: 'flex-start', marginBottom: 10 },
  msgText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate600, marginTop: 2, lineHeight: 17 },
  checks: { marginTop: 10, gap: 6 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkText: { fontSize: 12.5, fontWeight: '700', color: COLORS.dark },
  now: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 10 },
  nowLabel: { fontSize: 12.5, color: COLORS.slate500 },
  nowText: { fontSize: 12.5, fontWeight: '800', color: COLORS.dark, flexShrink: 1 },
  link: { color: COLORS.secondary, textDecorationLine: 'underline' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: RADIUS.md, paddingVertical: 12, backgroundColor: COLORS.primary, marginTop: 6 },
  btnText: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  hint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 8, lineHeight: 16 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.slate200 },
  rowTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  rowMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  flag: { fontSize: 11, color: COLORS.amber, marginTop: 2 },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  timeCell: { flexBasis: '47%', flexGrow: 1 },
  inputLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.slate600, marginBottom: 4, marginTop: 6 },
  input: { borderWidth: 1, borderColor: COLORS.slate200, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: COLORS.dark, backgroundColor: COLORS.white },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.slate100 },
  dayOn: { backgroundColor: COLORS.secondary },
  dayText: { fontSize: 12, fontWeight: '800', color: COLORS.slate700 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  smallText: { fontSize: 12, fontWeight: '800' },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11.5, fontWeight: '800' },
});
