import React, { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { PharmacyHeader, Field, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, InfoRow, SectionTitle } from '../../../components/ui';
import { PointsCard, ruleLines } from '../../../components/member-ui';
import {
  useCustomerChangePasswordMutation,
  useGetMyRemindersQuery,
  useGetShopInfoQuery,
  useRemoveCustomerPhotoMutation,
  useUpdateCustomerMeMutation,
  useUploadCustomerPhotoMutation,
} from '../../../store/api/customerApi';
import { customerProfileUpdated } from '../../../store/slices/authSlice';
import { logout, saveCustomerPatch } from '../../../store/session';
import { preparePrescriptionFile } from '../../../lib/prescription-upload';
import { ampm } from '../../../lib/reminders';
import { initials } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const formOf = (u) => ({ name: u.name || '', age: u.age ? String(u.age) : '', bloodGroup: u.bloodGroup || '', address: u.address || '' });

/** Photo and name, the points (big), my details, the medicines I take now, password, sign out */
export default function CustomerProfile() {
  const dispatch = useDispatch();
  const router = useRouter();
  const user = useSelector((s) => s.auth.user) || {};
  const [update, { isLoading: saving }] = useUpdateCustomerMeMutation();
  const [changePassword, { isLoading: changing }] = useCustomerChangePasswordMutation();
  const [uploadPhoto, { isLoading: uploading }] = useUploadCustomerPhotoMutation();
  const [removePhoto, { isLoading: removing }] = useRemoveCustomerPhotoMutation();
  const { data: med } = useGetMyRemindersQuery();
  const { data: shop } = useGetShopInfoQuery();
  const [form, setForm] = useState(null); // null = only showing
  const [msg, setMsg] = useState(null);
  const [photoMsg, setPhotoMsg] = useState('');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwMsg, setPwMsg] = useState(null);
  const [showPw, setShowPw] = useState(false);

  const running = (med?.reminders || []).filter((r) => r.state === 'running');
  const phone = shop?.pharmacy?.phone;
  const photoBusy = uploading || removing;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const keep = (data) => {
    dispatch(customerProfileUpdated(data));
    dispatch(saveCustomerPatch(data));
  };
  const save = async () => {
    setMsg(null);
    if (!form.name.trim()) return setMsg({ ok: false, text: 'নাম লিখুন।' });
    try {
      const res = await update({ name: form.name.trim(), address: form.address.trim(), age: form.age ? Number(form.age) : null, bloodGroup: form.bloodGroup }).unwrap();
      keep(res.data);
      setForm(null);
      setMsg({ ok: true, text: 'সেভ হয়েছে।' });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'সেভ করা যায়নি।' });
    }
  };
  const pickPhoto = async () => {
    setPhotoMsg('');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (r.canceled || !r.assets?.[0]) return;
    try {
      // made small first, so it also goes on a slow connection
      const file = r.assets[0].file ? r.assets[0] : await preparePrescriptionFile(r.assets[0]);
      const res = await uploadPhoto(file).unwrap();
      keep(res.data);
    } catch (e) {
      setPhotoMsg(e?.message || 'ছবি আপলোড হয়নি।');
    }
  };
  const dropPhoto = async () => {
    setPhotoMsg('');
    try {
      const res = await removePhoto().unwrap();
      keep(res.data);
    } catch (e) {
      setPhotoMsg(e?.message || 'ছবি সরানো যায়নি।');
    }
  };
  const changePw = async () => {
    setPwMsg(null);
    if (next.length < 6) return setPwMsg({ ok: false, text: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    try {
      await changePassword({ currentPassword: cur, newPassword: next }).unwrap();
      setCur('');
      setNext('');
      setPwMsg({ ok: true, text: 'পাসওয়ার্ড বদলানো হয়েছে।' });
    } catch (e) {
      setPwMsg({ ok: false, text: e?.message || 'পাসওয়ার্ড বদলানো যায়নি।' });
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 130 }} bottomOffset={120} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <PharmacyHeader height={150} title="আমার প্রোফাইল" />
      <View style={styles.body}>
        {/* who */}
        <Card style={styles.who}>
          <Pressable onPress={pickPhoto} disabled={photoBusy} accessibilityRole="button" accessibilityLabel="ছবি বদলান">
            {user.photoUrl ? (
              <Image source={{ uri: user.photoUrl }} style={styles.photo} />
            ) : (
              <View style={[styles.photo, styles.photoEmpty]}>
                <Text style={styles.photoText}>{initials(user.name)}</Text>
              </View>
            )}
            <View style={styles.camera}>{photoBusy ? <ActivityIndicator size="small" color={COLORS.white} /> : <Ionicons name="camera" size={14} color={COLORS.white} />}</View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={2}>{user.name}</Text>
            <Text style={styles.phone}>{user.phone}</Text>
            {user.isMember ? (
              <View style={styles.badge}>
                <Ionicons name="ribbon" size={13} color={COLORS.primaryDeep} />
                <Text style={styles.badgeText}>মেম্বার{user.memberCode ? ` · ${user.memberCode}` : ''}</Text>
              </View>
            ) : null}
            {user.photoUrl ? (
              <Pressable onPress={dropPhoto} disabled={photoBusy} hitSlop={8} accessibilityRole="button">
                <Text style={styles.photoRemove}>ছবি সরান</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
        {photoMsg ? <Text style={[styles.msg, { color: COLORS.accent }]}>{photoMsg}</Text> : null}

        {/* points */}
        {user.isMember ? (
          <View style={{ marginTop: 14 }}>
            <PointsCard points={user.points || 0} rule={user.membershipRule} onPress={() => router.push('/customer/points')} />
            <View style={styles.rules}>
              {ruleLines(user.membershipRule).map((t) => (
                <Text key={t} style={styles.ruleText}>• {t}</Text>
              ))}
            </View>
          </View>
        ) : (
          <Card style={[styles.join, { marginTop: 14 }]}>
            <SectionTitle icon="ribbon" title="মেম্বার হলে ছাড় ও পয়েন্ট পাবেন" tone={COLORS.amber} />
            {ruleLines(user.membershipRule).map((t) => (
              <Text key={t} style={styles.ruleText}>• {t}</Text>
            ))}
            <Text style={styles.joinText}>মেম্বার হতে ফার্মেসিতে যোগাযোগ করুন।</Text>
            {phone ? (
              <PrimaryButton title="ফার্মেসিতে ফোন করুন" icon="call" tone={COLORS.secondary} onPress={() => Linking.openURL(`tel:${phone}`)} style={{ marginTop: 12, height: 46 }} />
            ) : null}
          </Card>
        )}

        {/* details */}
        <Card style={{ marginTop: 14 }}>
          <SectionTitle
            icon="person"
            title="আমার তথ্য"
            right={
              form ? null : (
                <Pressable
                  onPress={() => {
                    setMsg(null);
                    setForm(formOf(user));
                  }}
                  hitSlop={10}
                  style={styles.edit}
                  accessibilityRole="button"
                >
                  <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.editText}>বদলান</Text>
                </Pressable>
              )
            }
          />
          {form ? (
            <>
              <Field label="নাম" required icon="person-outline" value={form.name} onChangeText={(v) => set('name', v)} placeholder="আপনার নাম" />
              <Field label="বয়স" icon="calendar-outline" value={form.age} onChangeText={(v) => set('age', v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="যেমন 45" style={{ marginTop: 12 }} />
              <Text style={styles.label}>রক্তের গ্রুপ</Text>
              <View style={styles.bloods}>
                {BLOOD.map((g) => {
                  const on = form.bloodGroup === g;
                  return (
                    <Pressable key={g} onPress={() => set('bloodGroup', on ? '' : g)} style={[styles.blood, on && styles.bloodOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <Text style={[styles.bloodText, on && { color: COLORS.white }]}>{g}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Field label="ঠিকানা" icon="location-outline" value={form.address} onChangeText={(v) => set('address', v)} placeholder="বাসা, রোড, এলাকা" multiline style={{ marginTop: 12 }} />
              {msg ? <Text style={[styles.msg, { color: COLORS.accent }]}>{msg.text}</Text> : null}
              <View style={styles.formBtns}>
                <Pressable onPress={() => setForm(null)} style={styles.cancel} accessibilityRole="button">
                  <Text style={styles.cancelText}>বাদ দিন</Text>
                </Pressable>
                <PrimaryButton title="সেভ করুন" icon="checkmark" onPress={save} loading={saving} style={{ flex: 1, height: 48 }} />
              </View>
            </>
          ) : (
            <>
              <InfoRow icon="person-outline" label="নাম" value={user.name} emptyText="দেওয়া নেই" />
              <InfoRow icon="calendar-outline" label="বয়স" value={user.age ? `${user.age} বছর` : ''} emptyText="দেওয়া নেই" />
              <InfoRow icon="water-outline" label="রক্তের গ্রুপ" value={user.bloodGroup} emptyText="দেওয়া নেই" />
              <InfoRow icon="call-outline" label="মোবাইল" value={user.phone} mono emptyText="দেওয়া নেই" />
              <InfoRow icon="location-outline" label="ঠিকানা" value={user.address} emptyText="দেওয়া নেই" last />
              {msg?.ok ? <Text style={[styles.msg, { color: COLORS.primary }]}>{msg.text}</Text> : null}
            </>
          )}
        </Card>

        {/* running medicines */}
        <Card style={{ marginTop: 14 }}>
          <SectionTitle icon="medkit" title="যে ওষুধ চলছে" hint={running.length ? `${running.length}টি ওষুধ` : undefined} tone="#7C3AED" />
          {running.map((r, i) => (
            <View key={r.id} style={[styles.med, i > 0 && styles.border]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.medName}>{r.medicineName}</Text>
                <Text style={styles.medSub}>{[r.dose, r.times.map(ampm).join(', ')].filter(Boolean).join(' · ')}</Text>
              </View>
              {r.stock && !r.stock.enough ? <Text style={[styles.medLeft, r.stock.daysLeft <= 3 && { color: COLORS.accent }]}>{r.stock.daysLeft > 0 ? `${r.stock.daysLeft} দিনের আছে` : 'আজ শেষ'}</Text> : null}
            </View>
          ))}
          {!running.length ? <Text style={styles.medSub}>এখন কোনো ওষুধ লেখা নেই।</Text> : null}
          <Pressable onPress={() => router.navigate('/customer/reminders')} style={styles.more} accessibilityRole="button">
            <Text style={styles.moreText}>{running.length ? 'ওষুধের সময় দেখুন' : 'ওষুধ যোগ করুন'}</Text>
            <Ionicons name="chevron-forward" size={16} color="#6D28D9" />
          </Pressable>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Pressable onPress={() => setShowPw((v) => !v)} style={styles.pwHead} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <SectionTitle icon="lock-closed" title="পাসওয়ার্ড বদলান" tone={COLORS.secondary} />
            </View>
            <Ionicons name={showPw ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.slate400} />
          </Pressable>
          {showPw ? (
            <>
              <Field label="এখনকার পাসওয়ার্ড" icon="key-outline" value={cur} onChangeText={setCur} secureTextEntry />
              <Field label="নতুন পাসওয়ার্ড" icon="lock-closed-outline" value={next} onChangeText={setNext} secureTextEntry style={{ marginTop: 12 }} hint="কমপক্ষে ৬ অক্ষর" />
              {pwMsg ? <Text style={[styles.msg, { color: pwMsg.ok ? COLORS.primary : COLORS.accent }]}>{pwMsg.text}</Text> : null}
              <PrimaryButton title="পাসওয়ার্ড বদলান" onPress={changePw} loading={changing} disabled={!cur || !next} tone={COLORS.secondary} style={{ marginTop: 14, height: 48 }} />
            </>
          ) : null}
        </Card>

        <Pressable onPress={() => dispatch(logout())} style={({ pressed }) => [styles.logout, SHADOW.card, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={19} color={COLORS.accent} />
          <Text style={styles.logoutText}>লগ আউট</Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  body: { paddingHorizontal: 18, marginTop: -10 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  photo: { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.slate100 },
  photoEmpty: { backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  photoText: { fontSize: 28, fontWeight: '900', color: COLORS.primaryDeep },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  photoRemove: { fontSize: 12, fontWeight: '700', color: COLORS.slate500, marginTop: 8 },
  name: { fontSize: 19, fontWeight: '900', color: COLORS.dark },
  phone: { fontSize: 14, color: COLORS.slate600, marginTop: 2, fontVariant: ['tabular-nums'] },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: COLORS.primarySoft },
  badgeText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDeep },
  rules: { marginTop: 10, paddingHorizontal: 6, gap: 2 },
  ruleText: { fontSize: 12.5, lineHeight: 19, color: COLORS.slate600 },
  join: { borderWidth: 1.5, borderColor: COLORS.amber },
  joinText: { fontSize: 14, fontWeight: '800', color: '#92400e', marginTop: 8 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginTop: 12, marginBottom: 6 },
  bloods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  blood: { width: 56, height: 40, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  bloodOn: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  bloodText: { fontSize: 14, fontWeight: '800', color: COLORS.slate700 },
  formBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancel: { height: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: COLORS.slate100, justifyContent: 'center' },
  cancelText: { fontSize: 14, fontWeight: '800', color: COLORS.slate700 },
  med: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  medName: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  medSub: { fontSize: 12.5, color: COLORS.slate500, marginTop: 2 },
  medLeft: { fontSize: 12, fontWeight: '800', color: COLORS.slate600 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 10, height: 42, borderRadius: 21, backgroundColor: '#EDE9FE' },
  moreText: { fontSize: 13.5, fontWeight: '800', color: '#6D28D9' },
  msg: { fontSize: 12.5, fontWeight: '700', marginTop: 10 },
  pwHead: { flexDirection: 'row', alignItems: 'center' },
  logout: { marginTop: 16, height: 52, borderRadius: 26, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
});
