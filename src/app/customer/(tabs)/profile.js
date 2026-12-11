import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { PharmacyHeader, Field, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, SectionTitle } from '../../../components/ui';
import { useCustomerChangePasswordMutation, useUpdateCustomerMeMutation } from '../../../store/api/customerApi';
import { customerProfileUpdated } from '../../../store/slices/authSlice';
import { logout, saveCustomerPatch } from '../../../store/session';
import { initials } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

/** Member card, name + address, password, sign out */
export default function CustomerProfile() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user) || {};
  const [update, { isLoading: saving }] = useUpdateCustomerMeMutation();
  const [changePassword, { isLoading: changing }] = useCustomerChangePasswordMutation();
  const [name, setName] = useState(user.name || '');
  const [address, setAddress] = useState(user.address || '');
  const [msg, setMsg] = useState(null);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwMsg, setPwMsg] = useState(null);
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    setName(user.name || '');
    setAddress(user.address || '');
  }, [user.name, user.address]);

  const save = async () => {
    setMsg(null);
    try {
      const res = await update({ name: name.trim(), address: address.trim() }).unwrap();
      dispatch(customerProfileUpdated(res.data));
      dispatch(saveCustomerPatch(res.data));
      setMsg({ ok: true, text: 'Saved.' });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not save.' });
    }
  };
  const changePw = async () => {
    setPwMsg(null);
    if (next.length < 6) return setPwMsg({ ok: false, text: 'New password must be at least 6 characters.' });
    try {
      const res = await changePassword({ currentPassword: cur, newPassword: next }).unwrap();
      setCur('');
      setNext('');
      setPwMsg({ ok: true, text: res.message || 'Password changed.' });
    } catch (e) {
      setPwMsg({ ok: false, text: e?.message || 'Could not change the password.' });
    }
  };

  const changed = name.trim() !== (user.name || '') || address.trim() !== (user.address || '');

  return (
    <KeyboardAwareScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 130 }} bottomOffset={120} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <PharmacyHeader height={150} subtitle="আমার প্রোফাইল" title="Profile" />
      <View style={styles.body}>
        {/* membership card */}
        <View style={[styles.member, SHADOW.float]}>
          <View style={styles.memberGlow} />
          <View style={styles.memberTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(user.name)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName} numberOfLines={1}>{user.name}</Text>
              <Text style={styles.memberPhone}>{user.phone}</Text>
            </View>
            <Ionicons name="medkit" size={22} color={COLORS.cream} />
          </View>
          <Text style={styles.memberLabel}>NETRO PHARMACY MEMBER</Text>
          <Text style={styles.memberCode}>{user.memberCode || '—'}</Text>
        </View>

        <Card style={{ marginTop: 16 }}>
          <SectionTitle icon="person" title="My details" />
          <Field label="Name" icon="person-outline" value={name} onChangeText={setName} placeholder="Your name" />
          <Field label="Delivery address" icon="location-outline" value={address} onChangeText={setAddress} placeholder="House, road, area" multiline style={{ marginTop: 12 }} />
          {msg ? <Text style={[styles.msg, { color: msg.ok ? COLORS.primary : COLORS.accent }]}>{msg.text}</Text> : null}
          <PrimaryButton title="Save" icon="checkmark" onPress={save} loading={saving} disabled={!changed || !name.trim()} style={{ marginTop: 14, height: 48 }} />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Pressable onPress={() => setShowPw((v) => !v)} style={styles.pwHead} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <SectionTitle icon="lock-closed" title="Change password" tone={COLORS.secondary} />
            </View>
            <Ionicons name={showPw ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.slate400} />
          </Pressable>
          {showPw ? (
            <>
              <Field label="Current password" icon="key-outline" value={cur} onChangeText={setCur} secureTextEntry />
              <Field label="New password" icon="lock-closed-outline" value={next} onChangeText={setNext} secureTextEntry style={{ marginTop: 12 }} hint="At least 6 characters" />
              {pwMsg ? <Text style={[styles.msg, { color: pwMsg.ok ? COLORS.primary : COLORS.accent }]}>{pwMsg.text}</Text> : null}
              <PrimaryButton title="Change password" onPress={changePw} loading={changing} disabled={!cur || !next} tone={COLORS.secondary} style={{ marginTop: 14, height: 48 }} />
            </>
          ) : null}
        </Card>

        <Pressable onPress={() => dispatch(logout())} style={({ pressed }) => [styles.logout, SHADOW.card, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={19} color={COLORS.accent} />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  body: { paddingHorizontal: 18, marginTop: -10 },
  member: { borderRadius: RADIUS.xl, padding: 20, backgroundColor: COLORS.primaryDeep, overflow: 'hidden' },
  memberGlow: { position: 'absolute', right: -60, top: -60, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,253,208,0.12)' },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '900', color: COLORS.primaryDeep },
  memberName: { fontSize: 17, fontWeight: '900', color: COLORS.white },
  memberPhone: { fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 1 },
  memberLabel: { marginTop: 22, fontSize: 10.5, letterSpacing: 1.5, fontWeight: '800', color: 'rgba(255,253,208,0.75)' },
  memberCode: { marginTop: 3, fontSize: 22, fontWeight: '900', color: COLORS.cream, letterSpacing: 1.5, fontVariant: ['tabular-nums'] },
  msg: { fontSize: 12.5, fontWeight: '700', marginTop: 10 },
  pwHead: { flexDirection: 'row', alignItems: 'center' },
  logout: { marginTop: 16, height: 52, borderRadius: 26, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
});
