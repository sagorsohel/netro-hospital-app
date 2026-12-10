import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { PharmacyHeader, Field, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, InfoRow, SectionTitle } from '../../../components/ui';
import { usePharmacyChangePasswordMutation } from '../../../store/api/pharmacyApi';
import { logout } from '../../../store/session';
import { PERMISSION_LABELS, roleLabel, userPermissions, ALL_PHARMACY_PERMISSIONS } from '../../../lib/pharmacy';
import { initials } from '../../../lib/format';
import { COLORS, SHADOW } from '../../../constants/theme';

export default function PharmacyProfile() {
  const dispatch = useDispatch();
  const { user, pharmacy } = useSelector((s) => s.auth);
  const perms = userPermissions(user);
  const full = perms.length === ALL_PHARMACY_PERMISSIONS.length;

  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState(null);
  const [change, { isLoading }] = usePharmacyChangePasswordMutation();

  const submit = async () => {
    setMsg(null);
    if (!current || next.length < 6) return setMsg({ bad: true, text: 'New password must be at least 6 characters.' });
    try {
      await change({ currentPassword: current, newPassword: next }).unwrap();
      setMsg({ bad: false, text: 'Password changed.' });
      setCurrent('');
      setNext('');
    } catch (e) {
      setMsg({ bad: true, text: e?.message || 'Could not change the password.' });
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 130 }} keyboardShouldPersistTaps="handled" bottomOffset={110} showsVerticalScrollIndicator={false}>
      <PharmacyHeader title={user?.name || 'Profile'} subtitle="My account" height={210}>
        <View style={styles.idRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user?.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.role}>{roleLabel(user?.role)}</Text>
            <Text style={styles.pharm} numberOfLines={1}>
              {pharmacy?.name} · #{pharmacy?.id}
            </Text>
          </View>
        </View>
      </PharmacyHeader>

      <View style={styles.body}>
        <Card>
          <SectionTitle icon="person-outline" title="Details" />
          <InfoRow icon="call-outline" label="Phone" value={user?.phone} mono />
          <InfoRow icon="mail-outline" label="Email" value={user?.email} />
          <InfoRow icon="storefront-outline" label="Pharmacy" value={pharmacy?.name} />
          <InfoRow icon="location-outline" label="Address" value={pharmacy?.address} />
          <InfoRow icon="keypad-outline" label="Pharmacy ID" value={pharmacy?.id ? `#${pharmacy.id}` : ''} mono last />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <SectionTitle icon="key-outline" title="What I can do" hint={full ? 'Full access' : 'Set by your pharmacy owner'} tone={COLORS.secondary} />
          <View style={styles.perms}>
            {ALL_PHARMACY_PERMISSIONS.map((k) => {
              const on = perms.includes(k);
              return (
                <View key={k} style={[styles.perm, on ? styles.permOn : styles.permOff]}>
                  <Ionicons name={on ? 'checkmark-circle' : 'close-circle'} size={13} color={on ? COLORS.primary : COLORS.slate400} />
                  <Text style={[styles.permText, { color: on ? COLORS.primaryDeep : COLORS.slate400 }]}>{PERMISSION_LABELS[k]}</Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.note}>Selling, stock and adding medicines work in this app. Other pages open on the pharmacy website.</Text>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Pressable onPress={() => setOpen((v) => !v)} style={styles.toggle}>
            <SectionTitle icon="lock-closed-outline" title="Change password" tone={COLORS.amber} right={<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.slate400} />} />
          </Pressable>
          {open && (
            <>
              <Field label="Current password" secureTextEntry value={current} onChangeText={setCurrent} />
              <Field label="New password" secureTextEntry value={next} onChangeText={setNext} style={{ marginTop: 12 }} hint="At least 6 characters" />
              {msg ? <Text style={[styles.msg, { color: msg.bad ? COLORS.accent : COLORS.primary }]}>{msg.text}</Text> : null}
              <PrimaryButton title="Save password" onPress={submit} loading={isLoading} style={{ marginTop: 14, height: 48 }} />
            </>
          )}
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
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 19, fontWeight: '800', color: COLORS.primaryDeep },
  role: { color: COLORS.cream, fontSize: 15, fontWeight: '800' },
  pharm: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5, marginTop: 2 },
  body: { paddingHorizontal: 16, marginTop: -4 },
  perms: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  permOn: { backgroundColor: COLORS.primarySoft },
  permOff: { backgroundColor: COLORS.slate100 },
  permText: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 11.5, color: COLORS.slate500, marginTop: 12, lineHeight: 17 },
  toggle: { marginBottom: -4 },
  msg: { fontSize: 12.5, fontWeight: '700', marginTop: 10 },
  logout: { marginTop: 16, height: 52, borderRadius: 26, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
});
